import {requestedReview} from './field-flow.js';
import {decodeDraft} from './survey-storage.js';
// Room storage is scoped to the signed-in account. Guest rooms are never
// uploaded on login. Each local write includes its outbox entry atomically.
export const authKey='field-login-v1';
export function account(){
  try{
    const id=JSON.parse(localStorage.getItem(authKey))?.user?.id;
    if(/^[a-f0-9-]{36}$/i.test(id))return id;
  }catch{}
  return '';
}
export function workspace(uid){
  const prefix=uid?'field-account:'+uid+':':'';
  function checkSession(){
    if(uid&&account()!==uid)throw Error('Session changed. Export your drawing before reloading.');
  }
  return {
    prefix,
    getItem:k=>localStorage.getItem(prefix+k),
    setItem(k,v){checkSession();localStorage.setItem(prefix+k,v);},
    removeItem(k){checkSession();localStorage.removeItem(prefix+k);}
  };
}
export function editRecord(data,base,uid){
  const record={actions:data.actions,history:data.history||[]};
  if(data.post)record.post=data.post;
  if(data.timeline)record.timeline=data.timeline;
  if(uid)record.sync={id:base?.id||crypto.randomUUID(),revision:base?.revision||0,
    mutation:crypto.randomUUID(),pending:true,...(base?.mediaSource?{mediaSource:base.mediaSource}:{})};
  return JSON.stringify(record);
}
// Keep the transfer intent in the same local write as the new room ID.
export function forkRecord(record,uid){
  return editRecord(record,{mediaSource:record.sync.id},uid);
}
export function acknowledge(local,sent,remote){
  if(!local?.sync||local.sync.id!==sent.id||remote.mutation!==sent.mutation||
    local.sync.revision!==sent.revision||remote.revision!==sent.revision+1)return null;
  const sync={...local.sync,revision:remote.revision,pending:local.sync.mutation!==sent.mutation};
  delete sync.mediaSource;
  return {...local,sync};
}
// Only adopt a server receipt when the exact edit and its contents are unchanged.
// A real edit in another tab must still trip the application's stale-write guard.
export function receiptOnly(before,after){
  if(!before||!after||before===after)return false;
  try{
    const {sync:a,...old}=JSON.parse(before),{sync:b,...next}=JSON.parse(after);
    return !!(a?.pending&&b&&a.id===b.id&&a.mutation===b.mutation&&
      b.revision===a.revision+1&&JSON.stringify(old)===JSON.stringify(next));
  }catch{return false;}
}

export function outbox(rooms,read){
  const pending=[],damaged=[];
  for(const room of rooms){
    try{
      const record=read(room.key);
      if(!record)continue;
      if(!Array.isArray(record.actions)||!record.sync?.id||!record.sync.mutation||
        !Number.isInteger(record.sync.revision))throw Error('Invalid room');
      if(record.sync.pending)pending.push(room);
    }catch{damaged.push(room);}
  }
  return {pending,damaged};
}

// The original schema requires at least one action. A blank survey is valid
// even on older clients. Preserve the distinction from a user-entered survey.
export function cloudDocument({actions,post,sync}){
  return actions.length?{actions,post:post||null,...(requestedReview(actions,sync?.id)?{reviewRequested:true}:{})}:
    {actions:[{type:'survey',site:'',slab:null}],post:null,empty:true};
}
export function documentActions(doc){
  return doc?.empty===true&&doc.actions?.length===1&&doc.actions[0]?.type==='survey'&&
    doc.actions[0].site===''&&doc.actions[0].slab===null&&!doc.post?[]:doc?.actions;
}
export const fields='id,title,revision,mutation,updated_at,designer';
// Validate only the outgoing snapshot. A damaged local edit must never replace
// the last good cloud copy, and unrelated rooms should keep syncing.
function validateUpload({sync,actions,post}){
  const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  const box=r=>r&&[r.x,r.y,r.w,r.h].every(Number.isFinite)&&r.w>0&&r.h>0;
  const validLayout=()=>{
    if(!Array.isArray(post.placements)||!Array.isArray(post.regions))return false;
    if(post.cleared===true)return post.mode==='marked'&&!post.placements.length&&!post.regions.length;
    const pending=post.pendingFit===true&&post.review===true&&Number.isFinite(post.minimum)&&post.minimum>0&&
      post.minimum<=50000&&typeof post.underBeams==='boolean'&&(post.mode==='marked')===!!post.regions.length;
    if(post.pendingFit&&!pending)return false;
    return post.format==='sunrooof-measured-post-v1'&&post.units==='mm'&&
      ['auto','size','marked','approved'].includes(post.mode)&&post.regions.every(box)&&
      (post.placements.length>0||pending&&!post.adjusted)&&post.placements.every(p=>box(p)&&typeof p.code==='string'&&p.code.length>0);
  };
  try{
    if(!uuid.test(sync?.id)||!uuid.test(sync.mutation)||!Number.isSafeInteger(sync.revision)||sync.revision<0||
      (actions.length&&post!=null&&!validLayout()))throw Error();
    decodeDraft(JSON.stringify({actions,history:[]}));
  }catch{
    throw Object.assign(Error('This drawing could not be checked. Keep a backup and review the local copy before syncing.'),{code:'INVALID_DRAFT'});
  }
}
export async function pushRoom(client,room,record){
  validateUpload(record);
  const {id,revision,mutation}=record.sync;
  const document=cloudDocument(record);
  if(new Blob([JSON.stringify(document)]).size>2000000)throw Object.assign(Error('Drawing exceeds 2 MB. Download a backup.'),{code:'TOO_LARGE'});
  const change={title:room.name,document,mutation};
  const table=()=>client.from('field_rooms');
  const write=revision?table().update({...change,revision:revision+1}).eq('id',id).eq('revision',revision)
    :table().insert({...change,id});
  const result=await write.select(fields).maybeSingle();
  if(result.data)return result.data;
  if(result.error && !['23505','40001'].includes(result.error.code))throw result.error;
  // A timed-out save may already have committed. Only accept our own write.
  const check=await table().select(fields).eq('id',id).maybeSingle();
  if(check.error)throw check.error;
  if(check.data?.mutation===mutation)return check.data;
  if(!check.data)throw Error('Room unavailable. Check your access.');
  return null;
}

// The room index is the route back to queued files, including a new room
// without a remote row. Unknown storage state must preserve that index too.
export const pendingEdit=key=>/(:ept-work|-pending-object|-pending-route)$/.test(key);
export function recoveryNeeded(scan,queued,copies){
  return !scan||queued!==0||!!scan.damaged.length||!!scan.pending.length||
    copies.some(([k])=>pendingEdit(k));
}
export function unchangedWorkspace(storage,prefix,snapshot){
  return Object.keys(storage).filter(k=>k.startsWith(prefix)).length===snapshot.length&&
    snapshot.every(([k,v])=>storage.getItem(k)===v);
}
