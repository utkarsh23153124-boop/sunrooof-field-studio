// Operator-only, excluded from Vercel. No service credential belongs in the PWA.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {download,partSize} from '../media-store.js';
import {roomFile,openRoomFile} from '../handoff.js';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const checkId=value=>{
  if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value))throw Error('Invalid record id');
  return value;
};
const parts=row=>row.hashes.map((_,i)=>[checkId(row.room_id),checkId(row.created_by),checkId(row.id),i].join('/'));
const data=async request=>{
  const {error,data}=await request;
  if(error)throw Error('Maintenance request failed. Check operator access and retry.');
  return data;
};
async function rows(client,table){
  const all=[];
  for(;;){
    const q=client.from(table).select('*');
    if(table==='field_history'||table==='field_reviews')q.order('room_id').order('revision');
    else q.order('id');
    const page=await q.range(all.length,all.length+99);
    // Older installations have no review table. Mark that explicitly, and
    // never swallow a permission, transport or mid-pagination error.
    if(table==='field_reviews'&&!all.length&&['42P01','PGRST205'].includes(page.error?.code))return null;
    const batch=await data(page);
    if(!batch.length)return all;
    all.push(...batch);
  }
}
function checkReviews(rooms,reviews){
  if(reviews==null)return;
  if(!Array.isArray(reviews))throw Error('Invalid review list');
  const revisions=new Map(rooms.map(r=>[r.id,r.revision])),seen=new Set();
  for(const review of reviews){
    const {room_id,revision,reviewer,reviewed_at}=review;
    const key=room_id+':'+revision;
    if(!Number.isSafeInteger(revision)||revision<1||!(revision<=revisions.get(room_id))||
       seen.has(key)||!Number.isFinite(Date.parse(reviewed_at)))throw Error('Invalid review reference');
    checkId(reviewer);seen.add(key);
  }
}
const write=(dir,name,bytes)=>writeFile(join(dir,name),bytes,{mode:0o600,flag:'wx'});
export async function backup(client,dir){
  await mkdir(dir,{mode:0o700});
  const files={},bucket=client.storage.from('field-media');
  async function add(name,bytes){await write(dir,name,bytes);files[name]=hash(bytes);}
  const rooms=await rows(client,'field_rooms'),history=await rows(client,'field_history');
  const media=await rows(client,'field_media'),reviews=await rows(client,'field_reviews');
  checkReviews(rooms,reviews);
  if(media.some(m=>m.deleting_at))throw Error('Complete the previous deletion job before making a snapshot.');
  for(const room of rooms){
    const text=roomFile(room.title,room.document.actions);
    openRoomFile(text);
    await add(checkId(room.id)+'.field.json',text);
  }
  for(const item of media){
    const file=await download(item,{get:path=>data(bucket.download(path))});
    await add(checkId(item.id)+'.media',new Uint8Array(await file.arrayBuffer()));
  }
  const end=await rows(client,'field_rooms');
  if(rooms.length!==end.length||rooms.some((r,i)=>r.id!==end[i].id||r.mutation!==end[i].mutation)
    ||JSON.stringify(history)!==JSON.stringify(await rows(client,'field_history'))
    ||JSON.stringify(media)!==JSON.stringify(await rows(client,'field_media'))
    ||JSON.stringify(reviews)!==JSON.stringify(await rows(client,'field_reviews')))
    throw Error('Data changed during snapshot. Retry in a new folder.');
  await add('records.json',JSON.stringify({rooms,history,media,reviews}));
  // Only publish a completion marker after an offline recovery drill succeeds.
  const manifest={version:1,created:new Date().toISOString(),files};
  const counts=await verifyContents(dir,manifest);
  await write(dir,'manifest.json',JSON.stringify(manifest));
  return counts;
}
export async function verify(dir){
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  return verifyContents(dir,manifest);
}
async function verifyContents(dir,manifest){
  if(manifest.version!==1)throw Error('Unsupported snapshot');
  const remaining=new Set(Object.keys(manifest.files));
  const checked=async name=>{
    if(!remaining.delete(name))throw Error('Backup manifest missing or duplicate file.');
    const bytes=await readFile(join(dir,name));
    if(hash(bytes)!==manifest.files[name])throw Error('Backup does not match its manifest.');
    return bytes;
  };
  const {rooms,history,media,reviews}=JSON.parse(await checked('records.json'));
  checkReviews(rooms,reviews);
  const ids=new Set();
  for(const r of rooms){
    const restored=openRoomFile(await checked(checkId(r.id)+'.field.json'));
    if(restored.name!==r.title.trim()||JSON.stringify(restored.actions)!==JSON.stringify(r.document.actions))
      throw Error('Drawing recovery mismatch');
    ids.add(r.id);
  }
  for(const h of history){
    if(!ids.has(h.room_id))throw Error('Missing room history reference');
    openRoomFile(roomFile(h.title,h.document.actions));
  }
  for(const m of media){
    if(!ids.has(m.room_id))throw Error('Missing media reference');
    const blob=new Blob([await checked(checkId(m.id)+'.media')]);
    if(blob.size!==m.bytes)throw Error('Media recovery mismatch');
    let start=0;
    await download(m,{get:async()=>{const part=blob.slice(start,start+partSize);start+=part.size;return part;}});
  }
  if(remaining.size)throw Error('Unreferenced file in backup manifest.');
  return {rooms:rooms.length,history:history.length,media:media.length,reviews:reviews?.length??null};
}
export const due=(row,now)=>!row.legal_hold&&row.delete_after!=null&&Date.parse(row.delete_after)<=Date.parse(now);
export async function retention(client,apply=false,now=new Date().toISOString()){
  const records=(await rows(client,'field_media')).filter(m=>due(m,now));
  let removed=0;
  if(apply)for(const item of records){
    // Claim first. A concurrent hold or change to the schedule cancels this attempt.
    const id=checkId(item.id);
    const claim=item.deleting_at?item:await data(client.from('field_media').update({deleting_at:now})
      .eq('id',id).eq('delete_after',item.delete_after).eq('legal_hold',false)
      .is('deleting_at',null).select('*').maybeSingle());
    if(!claim)continue;
    const paths=parts(claim);
    if(paths.length){
      const bucket=client.storage.from('field-media');
      await data(bucket.remove(paths));
      // A retry may see zero removals if the previous run removed the bytes.
      // Keep the claim until the exact file folder is confirmed empty.
      const prefix=paths[0].slice(0,paths[0].lastIndexOf('/'));
      const remaining=await data(bucket.list(prefix,{limit:1}));
      if(!Array.isArray(remaining)||remaining.length)throw Error('Storage removal not confirmed');
    }
    const deleted=await data(client.from('field_media').delete().eq('id',id)
      .eq('deleting_at',claim.deleting_at).eq('legal_hold',false).select('id').single());
    if(deleted.id!==id)throw Error('Removal incomplete');
    removed++;
  }
  return {due:records.length,removed};
}
async function run(){
  const [cmd,arg]=process.argv.slice(2);
  if(cmd==='verify'&&arg)return verify(resolve(arg));
  if(!(cmd==='backup'&&arg||cmd==='retention'&&(!arg||arg==='--apply')))throw Error('Use backup <new folder>, verify <folder> or retention [--apply]');
  const {createClient}=await import('@supabase/supabase-js');
  const secret=process.env.FIELD_MAINTENANCE_KEY;
  if(!secret)throw Error('Missing server-only maintenance credential.');
  const client=createClient('https://wbigfnfbsicctulpjawt.supabase.co',secret,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  if(cmd==='backup')return backup(client,resolve(arg));
  return retention(client,arg==='--apply');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  run().then(console.log).catch(e=>{console.error(e.message);process.exitCode=1;});
