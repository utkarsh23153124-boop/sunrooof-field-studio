import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewRoom, openRoomFile, roomFile, roomDetails} from '../handoff.js';
import {wallsFor} from '../model.js';
const wall={type:'wall',angle:0,length:3000,rise:0};
const survey={type:'survey',site:'Site 2',slab:3754};
const beam={type:'feature',kind:'Beam',wall:0,run:0,span:3000,width:235,gap:300,side:1,fitWall:true,drop:310,depth:null,positionSource:'wall extent'};

test('a room transfer preserves measured zero, unknown depth, extent and room details',()=>{
  const actions=[wall,survey,{...beam,gap:0}];
  const copy=openRoomFile(roomFile('Dresser',actions));
  assert.deepEqual(copy,{name:'Dresser',actions});
  assert.deepEqual(roomDetails(copy.actions),survey);
});
test('handoff distinguishes wall extent from a verified offset without requiring beam thickness',()=>{
  const ws=wallsFor([wall]);
  let checks=reviewRoom(ws,[beam],survey);
  assert.equal(checks[0].target,'walls');
  assert.match(checks[1].text,/wall offset/);
  assert.doesNotMatch(checks[1].text,/depth/);
  checks=reviewRoom(ws,[{...beam,clearanceMeasured:true,depth:200}],survey);
  assert.deepEqual(checks.map(x=>x.target),['walls']);
});
test('closed rectangle with a slab height and a measured door has no pending checks',()=>{
  const ws=wallsFor([0,90,180,270].map(angle=>({...wall,angle})));
  const door={kind:'Door',wall:1,height:2100,positionSource:'measured offsets'};
  assert.deepEqual(reviewRoom(ws,[door],survey),[]);
  assert.match(reviewRoom(ws,[{...door,positionSource:'placed on plan'}],survey)[0].text,/measured position/);
});
test('room imports reject incompatible units, damaged references and unsafe labels',()=>{
  const file=JSON.parse(roomFile('A',[wall,survey]));
  for(const change of [{units:'in'},{version:99},{roomName:'A\nB'},{actions:[beam]},{actions:[{...survey,slab:-1}]},{actions:[wall,{...beam,name:'A\nB'}]}]){
    assert.throws(()=>openRoomFile(JSON.stringify({...file,...change})));
  }
});

test('AC units use a single bottom height, preserving old depth data without requiring it',()=>{
  const walls=[0,90,180,270].map(angle=>({...wall,angle}));
  const ws=wallsFor(walls);
  const ac={type:'feature',kind:'AC',wall:0,run:800,span:900,width:900,gap:500,side:1,
    positionSource:'measured offsets',heightReading:{from:'floor',mm:2700}};
  assert.deepEqual(reviewRoom(ws,[ac],survey),[]);
  const unread=reviewRoom(ws,[{...ac,heightReading:null}],survey);
  assert.match(unread[0].text,/floor to bottom of AC unit/);
  assert.doesNotMatch(unread[0].text,/depth/);
  const old={...ac,depth:300};
  const restored=openRoomFile(roomFile('Old AC',[...walls,survey,old])).actions.at(-1);
  assert.deepEqual(restored,old);
  assert.deepEqual(reviewRoom(ws,[restored],{...survey,slab:2800}),[]);
  assert.match(reviewRoom(ws,[ac],{...survey,slab:2600})[0].text,/AC bottom exceeds/);
});
