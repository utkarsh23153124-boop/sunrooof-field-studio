import test from 'node:test';
import assert from 'node:assert/strict';
import {cadName,deliveryState,requestedReview} from '../field-flow.js';
import {surveyChecks,surveyRevision,roomFile,openRoomFile} from '../handoff.js';
import {cloudDocument} from '../cloud-store.js';
import {wallsFor} from '../model.js';
import {rectangleWalls} from '../curves.js';

const boundary=rectangleWalls(6200,5000),walls=wallsFor(boundary);
const site={type:'survey',site:'Site A',siteClient:'Client A',siteFloor:'मंज़िल २',slab:3200};
const confirmed=surveyRevision(walls,[],site);
const sync={id:'room-a',revision:3,mutation:'latest',pending:false};
const ready={...site,confirmed,designerRequest:{room:sync.id,check:confirmed}};

test('checklist is required even for a room with no objects',()=>{
  assert.ok(surveyChecks(walls,[],site).some(c=>c.target==='confirm'));
  assert.deepEqual(surveyChecks(walls,[],ready),[]);
  assert.equal(cadName('Floor/2',true),'Floor_2 - DRAFT - measured.dxf');
  assert.equal(cadName('Bedroom',false),'Bedroom - measured.dxf');
});

test('a designer request keeps the sign-off and existing layout, without granting access',()=>{
  assert.equal(surveyRevision(walls,[],ready),confirmed);
  const actions=[...boundary,ready],post={placements:[{code:'demo'}]};
  const doc=cloudDocument({actions,sync,post});
  assert.deepEqual(doc,{actions,post,reviewRequested:true});
  assert.equal(cloudDocument({actions,sync:{...sync,id:'room-b'}}).reviewRequested,undefined);
  assert.equal(cloudDocument({actions:[...boundary,{...site,confirmed}],sync}).reviewRequested,undefined);
});

test('editing dimensions, adding an object or rechecking an edited room requires a new request',()=>{
  const edited={...ready,slab:3600};
  const checked={...edited,confirmed:surveyRevision(walls,[],edited)};
  assert.ok(surveyChecks(walls,[],edited).some(c=>c.target==='confirm'));
  for(const actions of [
    [...boundary,edited],[...boundary,checked],[...rectangleWalls(6200,4900),ready],
    [...boundary,ready,{type:'feature',kind:'Beam'}],[ready]
  ])assert.equal(requestedReview(actions,sync.id),false);
});

test('new room metadata survives file round-trip while old rooms still open',()=>{
  for(const details of [site,{type:'survey',slab:3200,site:''}]){
    const actions=[...boundary,details];
    assert.deepEqual(openRoomFile(roomFile('Room',actions)).actions,actions);
  }
  const invalid={...site,siteFloor:'0'.repeat(101)};
  assert.throws(()=>openRoomFile(roomFile('Room',[...boundary,invalid])));
});

test('only a matching cloud receipt can report availability to the assigned designer',()=>{
  const remote={...sync,designer:'designer@example.invalid'};
  assert.equal(deliveryState(sync,remote),'assigned');
  assert.equal(deliveryState({...sync,pending:true},remote),'pending');
  assert.equal(deliveryState(sync,null),'unavailable');
  assert.equal(deliveryState(sync,{...remote,id:'b'}),'unavailable');
  assert.equal(deliveryState(sync,{...remote,revision:4}),'changed');
  assert.equal(deliveryState(sync,{...remote,mutation:'different'}),'changed');
  assert.equal(deliveryState(sync,{...sync,requested:'true'}),'requested');
  assert.equal(deliveryState(sync,{...sync,requested:'false'}),'unassigned');
});
