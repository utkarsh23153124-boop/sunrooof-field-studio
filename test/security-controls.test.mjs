import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {upload,digest,partSize} from '../media-store.js';
import {rectangleWalls} from '../curves.js';
import {backup,verify,retention,due} from '../ops/maintenance.mjs';
import {verifyAdmin} from '../workspace-security.js';

test('pausing a queued upload preserves the completed part and prevents further publishing',async()=>{
  let paused=false,writes=0,published=0;
  const blob=new Blob([new Uint8Array(partSize),'second']);
  const item={owner:'worker',room_id:'room',id:'file',bytes:blob.size,blob};
  const remote={paused:()=>paused,put:async()=>writes++,publish:async()=>published++};
  await assert.rejects(upload(item,remote,hashes=>{item.hashes=hashes;paused=true;}),/paused/);
  assert.equal(writes,1);assert.equal(published,0);
  await assert.rejects(upload({...item,bytes:0},remote),/paused/);
  paused=false;
  await upload(item,remote);
  assert.equal(writes,2);assert.equal(published,1);
});
test('a verified admin session needs no extra prompt and MFA provider errors fail closed',async()=>{
  const auth={mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}})}};
  await verifyAdmin({auth});
  auth.mfa.getAuthenticatorAssuranceLevel=async()=>({error:Error('offline')});
  await assert.rejects(verifyAdmin({auth}),/offline/);
});
test('retention only selects records scheduled by an operator and never applies on a dry run',async()=>{
  const now='2026-12-29T00:00:00Z',past={delete_after:'2026-01-01T00:00:00Z',legal_hold:false};
  assert.ok(due(past,now));
  for(const row of [{},{...past,legal_hold:true},{...past,delete_after:'2027-01-01'}, {delete_after:null}])
    assert.ok(!due(row,now));
  const client={from:()=>({select(){return this;},order(){return this;},range:start=>({data:start?[]:[past]})})};
  assert.deepEqual(await retention(client,false,now),{due:1,removed:0});
});
test('retention resumes a claimed record, keeps metadata if storage fails and honors a concurrent hold',async()=>{
  const now='2026-12-29T00:00:00Z';
  const row={id:randomUUID(),created_by:randomUUID(),room_id:randomUUID(),hashes:['h1','h2'],delete_after:now,legal_hold:false};
  let removed=false,held=true,fail=true,leftover=true;
  const client={
    from:()=>({select(){return this;},order(){return this;},range:start=>({data:start?[]:[row]}),
      eq(){return this;},is(){return this;},update(){return this;},delete(){return this;},
      maybeSingle(){return {data:held?null:Object.assign(row,{deleting_at:now})};},
      single(){removed=true;return {data:{id:row.id}};}
    }),
    storage:{from:()=>({list(prefix){
      assert.equal(prefix,[row.room_id,row.created_by,row.id].join('/'));
      return {data:leftover?[{name:'0'}]:[]};
    },remove(paths){assert.equal(paths.length,2);return fail?{error:Error()}:{data:[]};}})}
  };
  assert.equal((await retention(client,true,now)).removed,0);held=false;
  await assert.rejects(retention(client,true,now));assert.equal(removed,false);
  fail=false;await assert.rejects(retention(client,true,now),/not confirmed/);assert.equal(removed,false);
  leftover=false;assert.equal((await retention(client,true,now)).removed,1);assert.ok(removed);
});
test('backup drill restores editable room, history, photo and video and rejects damaged media',async()=>{
  const base=await mkdtemp(join(tmpdir(),'field-qa-')),dir=join(base,'snapshot');
  try{
    const room={id:randomUUID(),title:'Sample',document:{actions:[{type:'survey',site:'Test',slab:3000},...rectangleWalls(6000,5000)]}};
    const media=[],files=new Map();
    for(const kind of ['photo','video']){
      const id=randomUUID(),blob=new Blob([kind+' fixture']);
      files.set(id,blob);
      media.push({room_id:room.id,id,kind,created_by:randomUUID(),hashes:[await digest(blob)],bytes:blob.size});
    }
    const tables={field_rooms:[room],field_history:[{...room,room_id:room.id}],field_media:media,field_reviews:[]};
    const client={from:t=>({select(){return this;},order(){return this;},range:start=>({data:start?[]:tables[t]})}),
      storage:{from:()=>({download:key=>({data:files.get(key.split('/')[2])})})}};
    assert.deepEqual(await backup(client,dir),{rooms:1,history:1,media:2,reviews:0});
    assert.equal((await stat(join(dir,'records.json'))).mode&0o077,0);
    await assert.rejects(backup(client,dir));
    await writeFile(join(dir,media[0].id+'.media'),'missing');
    await assert.rejects(verify(dir),/manifest/);
  }finally{await rm(base,{recursive:true,force:true});}
});

test('a backup includes revision-specific designer receipts and detects changing reviews',async()=>{
  const base=await mkdtemp(join(tmpdir(),'field-review-'));
  try{
    const room={id:randomUUID(),title:'Kitchen',revision:7,document:{actions:[{type:'survey',site:'Site',slab:3000}]}};
    const review={room_id:room.id,reviewer:randomUUID(),reviewed_at:'2026-12-31T10:00:00Z',revision:1};
    let receipts=()=>({data:[review]});
    const client={storage:{from:()=>({})},from:table=>({
      select(){return this;},order(column){
        if(table==='field_reviews')assert.notEqual(column,'id');
        return this;
      },
      range(start){
        if(start)return {data:[]};
        if(table==='field_reviews')return receipts();
        return {data:table==='field_rooms'?[room]:[]};
      }
    })};
    const dir=join(base,'good');
    assert.equal((await backup(client,dir)).reviews,1);
    assert.deepEqual(JSON.parse(await readFile(join(dir,'records.json'),'utf8')).reviews,[review]);
    assert.equal((await verify(dir)).reviews,1);
    let pass=0;
    receipts=()=>({data:pass++?[]:[review]});
    await assert.rejects(backup(client,join(base,'changing')),/Data changed/);
    receipts=()=>({data:[{...review,revision:8}]});
    await assert.rejects(backup(client,join(base,'future')),/review/i);
    receipts=()=>({error:{code:'42501'}});
    await assert.rejects(backup(client,join(base,'denied')),/Maintenance/);
    receipts=()=>({error:{code:'PGRST205'}});
    assert.equal((await backup(client,join(base,'legacy'))).reviews,null);
  }finally{await rm(base,{recursive:true,force:true});}
});
