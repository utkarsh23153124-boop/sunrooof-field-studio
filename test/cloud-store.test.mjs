import test from 'node:test';
import assert from 'node:assert/strict';
import {account,authKey,workspace,acknowledge,editRecord,forkRecord,pushRoom} from '../cloud-store.js';
const draft={actions:[{type:'survey',site:'Pilot',slab:3000}],history:[[]],post:{format:'sunrooof-measured-post-v1',units:'mm',mode:'auto',regions:[],placements:[{code:'CL4A',x:1500,y:600,w:1318,h:1868}]}};
const make=(data=draft,base=null)=>JSON.parse(editRecord(data,base,'test'));
test('guest records stay local, authenticated records include durable pending state',()=>{
  const guest=JSON.parse(editRecord(draft,null,''));
  assert.deepEqual(guest,draft);
  const a=make(), b=make(draft,a.sync);
  assert.equal(a.sync.id,b.sync.id);
  assert.notEqual(a.sync.mutation,b.sync.mutation);
  assert.equal(a.sync.pending,true);
  assert.equal(a.sync.revision,0);
  assert.deepEqual(b.post,draft.post);
});
test('an edit during a request keeps its own data and advances the base revision',()=>{
  const a=make(),b=make({...draft,post:{placements:[{x:1800}]}},a.sync);
  const ack=acknowledge(b,a.sync,{revision:1,mutation:a.sync.mutation});
  assert.equal(ack.sync.revision,1);
  assert.equal(ack.sync.pending,true);
  assert.equal(ack.post.placements[0].x,1800);
  assert.equal(acknowledge(ack,a.sync,{revision:1,mutation:a.sync.mutation}),null);
  assert.equal(acknowledge(ack,ack.sync,{revision:2,mutation:ack.sync.mutation}).sync.pending,false);
});
test('unrelated or stale replies cannot mark a draft synced',()=>{
  const a=make(),b=make();
  assert.equal(acknowledge(a,b.sync,{revision:1,mutation:b.sync.mutation}),null);
  assert.equal(acknowledge(a,a.sync,{revision:1,mutation:b.sync.mutation}),null);
  assert.equal(acknowledge(a,a.sync,{revision:3,mutation:a.sync.mutation}),null);
});
function stub(write,read){
  const api={from:()=>api,select:()=>api,eq:(key,value)=>{api.filters[key]=value;return api;},filters:{},
    insert:x=>{api.sent=x;return api;},update:x=>{api.sent=x;return api;},maybeSingle:()=>[write,read][api.n++] ,n:0};
  return api;
}
test('cloud saves exclude undo history and match the original revision',async()=>{
  const a=make();a.sync.revision=2;
  const api=stub({data:{revision:3,mutation:a.sync.mutation}});
  await pushRoom(api,{name:'Test'},a);
  assert.deepEqual(api.filters,{id:a.sync.id,revision:2});
  assert.equal(api.sent.revision,3);
  assert.deepEqual(api.sent.document,{actions:draft.actions,post:draft.post});
});
test('lost response is idempotent, foreign writes require a conflict copy',async()=>{
  const a=make(),committed={revision:1,mutation:a.sync.mutation};
  assert.deepEqual(await pushRoom(stub({error:{code:'23505'}},{data:committed}),{},a),committed);
  assert.equal(await pushRoom(stub({data:null},{data:{mutation:'other'}}),{},a),null);
  await assert.rejects(pushRoom(stub({data:null},{data:null}),{},a),/unavailable/);
  await assert.rejects(pushRoom(stub({error:Error('offline')}),{},a),/offline/);
});

import {receiptOnly,outbox,cloudDocument,documentActions} from '../cloud-store.js';
import {decodeDraft} from '../survey-storage.js';

test('a second tab accepts a sync receipt but never a different saved drawing',()=>{
  const a=make();
  const ack=acknowledge(a,a.sync,{revision:1,mutation:a.sync.mutation});
  const receipt=b=>receiptOnly(JSON.stringify(a),JSON.stringify(b));
  assert.equal(receipt(ack),true);
  assert.equal(receipt({...ack,actions:[]}),false);
  assert.equal(receipt({...ack,post:null}),false);
  assert.equal(receipt({...ack,sync:{...ack.sync,mutation:'other'}}),false);
  assert.equal(receipt({...ack,sync:{...ack.sync,revision:2}}),false);
  assert.equal(receiptOnly('{bad',JSON.stringify(ack)),false);
  const b=make({...draft,history:[[],draft.actions]},a.sync);
  const pending=acknowledge(b,a.sync,{revision:1,mutation:a.sync.mutation});
  assert.equal(pending.sync.pending,true);
  assert.equal(receiptOnly(JSON.stringify(b),JSON.stringify(pending)),true);
});
test('one corrupt room cannot suppress pending uploads for other rooms',()=>{
  const rooms=['bad','pending','empty','invalid','done'].map(key=>({key}));
  const done=make();done.sync.pending=false;
  const raw={bad:'{',pending:JSON.stringify(make()),invalid:'{}',done:JSON.stringify(done)};
  const result=outbox(rooms,k=>JSON.parse(raw[k]??null));
  assert.deepEqual(result.pending,[rooms[1]]);
  assert.deepEqual(result.damaged,[rooms[0],rooms[3]]);
});
test('undo to empty can be saved and recovered on both old and new clients',async()=>{
  const a=make({actions:[],history:[draft.actions],post:draft.post});
  a.sync.revision=1;
  const api=stub({data:{revision:2,mutation:a.sync.mutation}});
  await pushRoom(api,{name:'Test'},a);
  const doc=api.sent.document;
  assert.equal(doc.actions.length,1);
  assert.equal(doc.post,null);
  assert.deepEqual(documentActions(doc),[]);
  assert.doesNotThrow(()=>decodeDraft(JSON.stringify({...doc,history:[]})));
  const userEntered={actions:doc.actions};
  assert.deepEqual(documentActions(cloudDocument(userEntered)),userEntered.actions);
  assert.deepEqual(documentActions(cloudDocument(draft)),draft.actions);
});

test('damaged but parseable pending rooms never reach the database',async()=>{
  for(const a of [{...make(),actions:[{type:'wall',length:-10,angle:0,rise:0}]},
    {...make(),actions:[{type:'invalid'}]}, {...make(),post:{placements:[]}},
    {...make(),sync:{...make().sync,revision:-1}}, {...make(),sync:{...make().sync,id:'broken'}}]){
    const api=stub();
    await assert.rejects(pushRoom(api,{name:'Room'},a),{code:'INVALID_DRAFT'});
    assert.equal(api.sent,undefined);
  }
});
test('clearing a marked design syncs without restoring the old layout',async()=>{
  const a=make({...draft,post:{mode:'marked',cleared:true,regions:[],placements:[]}});
  const api=stub({data:{revision:1,mutation:a.sync.mutation}});
  await pushRoom(api,{name:'Room'},a);
  assert.deepEqual(api.sent.document.post,a.post);
});

test('pending fit can sync only as a review draft with valid limits',async()=>{
  const post={...draft.post,minimum:3600,underBeams:false,review:true,pendingFit:true,placements:[]};
  const a=make({...draft,post}),api=stub({data:{revision:1,mutation:a.sync.mutation}});
  await pushRoom(api,{name:'Room'},a);
  assert.deepEqual(api.sent.document.post,post);
  for(const change of [{review:false},{mode:'marked'},{minimum:0},{adjusted:true}]){
    const bad=stub();
    await assert.rejects(pushRoom(bad,{name:'Room'},make({...draft,post:{...post,...change}})),{code:'INVALID_DRAFT'});
    assert.equal(bad.sent,undefined);
  }
});

test('Keep both versions remembers the local media source until the new room is acknowledged',()=>{
  const original=make();
  original.sync.revision=3;
  const copy=JSON.parse(forkRecord(original,'test'));
  assert.notEqual(copy.sync.id,original.sync.id);
  assert.equal(copy.sync.mediaSource,original.sync.id);
  assert.equal(copy.sync.revision,0);
  const newer=make(copy,copy.sync);
  assert.equal(newer.sync.mediaSource,original.sync.id);
  assert.deepEqual(cloudDocument(newer),{actions:draft.actions,post:draft.post});
  const received=acknowledge(newer,copy.sync,{revision:1,mutation:copy.sync.mutation});
  assert.equal(received.sync.pending,true);
  assert.equal(received.sync.mediaSource,undefined);
  assert.equal(received.sync.id,copy.sync.id);
});

test('a stale tab cannot discard an account draft after switching accounts',()=>{
  const storage=new Map(),original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }});
  try{
    const login=()=>storage.set(authKey,JSON.stringify({user:{id:crypto.randomUUID()}}));
    login();
    const store=workspace(account()),key='kitchen:ept-work';
    store.setItem(key,'Draft A');
    login();
    const second=workspace(account());
    second.setItem(key,'Draft B');
    assert.throws(()=>store.setItem(key,'changed'),/Session changed/);
    assert.throws(()=>store.removeItem(key),/Session changed/);
    assert.equal(store.getItem(key),'Draft A');
    second.removeItem(key);
    assert.equal(second.getItem(key),null);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});
