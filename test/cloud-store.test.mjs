import test from 'node:test';
import assert from 'node:assert/strict';
import {acknowledge,editRecord,pushRoom} from '../cloud-store.js';
const draft={actions:[{type:'survey',site:'Pilot',slab:3000}],history:[[]],post:{placements:[{x:1500}]}};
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
