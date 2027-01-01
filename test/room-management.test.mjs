import test from 'node:test';
import assert from 'node:assert/strict';
import {activeRooms,removeFromList,restoreToList,checkedRoomName,copyMeasurements} from '../room-management.js';
import {readRooms} from '../survey-storage.js';
import {measuredHeight,parseLength,requireSiteMeasurements,windowSill,windowAfterHeightChange} from '../model.js';

const first='sunrooof-field-v1';
const fresh=()=>({key:'field-room-2',name:'Room 1'});

test('removing the only room and reloading preserves the original key for Restore',()=>{
  const index=readRooms(null,first);
  removeFromList(index,first,fresh(),123);
  assert.deepEqual(activeRooms(index),[fresh()]);
  const restored=readRooms(JSON.stringify({...index,current:first}),first);
  assert.equal(restored.current,fresh().key);
  restoreToList(restored,first);
  assert.deepEqual(activeRooms(restored).map(r=>r.key),[first,fresh().key]);
  assert.throws(()=>restoreToList(restored,first));
});

test('removing a different room does not switch the drawing or accept stale deletions',()=>{
  const index=readRooms(null,first);
  index.rooms.push(fresh());
  removeFromList(index,fresh().key,null);
  assert.equal(index.current,first);
  assert.throws(()=>removeFromList(index,fresh().key,null));
  assert.throws(()=>readRooms(JSON.stringify({rooms:[{...fresh(),deletedAt:-1}]}),first));
});

test('room renames check active duplicates and reject blank or oversized titles',()=>{
  const rooms=[{key:first,name:'Room A'},{key:'next',name:'Room B'}];
  assert.equal(checkedRoomName(rooms,first,' Room A '),'Room A');
  for(const name of [' room   b ','   ','x'.repeat(65)])assert.throws(()=>checkedRoomName(rooms,first,name));
  rooms[1].deletedAt=22;
  assert.equal(checkedRoomName(rooms,first,'Room B'),'Room B');
});

test('copies are independent drawings without the previous approvals or shared walls',()=>{
  const source=[{type:'survey',slab:3000,approved:true,confirmed:'signed',connections:[{}],designerRequest:{},curveCheck:{}},
    {type:'feature',kind:'Door',height:1200,span:1500}];
  const copy=copyMeasurements(source);
  assert.deepEqual(copy[0],{type:'survey',slab:3000});
  copy[1].height=2000;
  assert.equal(source[1].height,1200);
  assert.equal(source[0].approved,true);
});

test('a millimetre door is compared with the physical room height, including exact fits',()=>{
  const door={kind:'Door',span:parseLength('1500','mm'),height:parseLength('1200','mm')};
  const slab=measuredHeight('slab',parseLength('10','ft')).slab;
  assert.doesNotThrow(()=>requireSiteMeasurements(door,slab));
  assert.doesNotThrow(()=>requireSiteMeasurements(door,1200));
  assert.throws(()=>requireSiteMeasurements(door,900));
  assert.equal(windowSill(slab,door.height,parseLength('1','ft')),1543.2);
  assert.throws(()=>requireSiteMeasurements({...door,kind:'WallCutout',topDrop:1900},slab));
});

test('room correction keeps the measured edge fixed and is reversible',()=>{
  for(const ref of ['slab','ceiling']){
    const from={ref,mm:3000},to={ref,mm:3200};
    const top=Object.freeze({kind:'Window',height:1200,sill:1200,sillReference:ref});
    const moved=windowAfterHeightChange(top,from,to);
    assert.equal(moved.sill,1400);
    assert.deepEqual(windowAfterHeightChange(moved,to,from),top);
    assert.equal(windowAfterHeightChange(top,from,{ref,mm:1800}).sill,0);
    assert.throws(()=>windowAfterHeightChange(top,from,{ref,mm:1799}),/top gap/);
    const floor={kind:'Window',height:1200,sill:1200};
    assert.equal(windowAfterHeightChange(floor,from,to),floor);
    const newSurface=windowAfterHeightChange(top,from,{ref:'shed',mm:3300});
    assert.deepEqual(newSurface,{...floor,approximate:true});
  }
});
