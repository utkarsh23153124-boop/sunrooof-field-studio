import test from 'node:test';
import assert from 'node:assert/strict';
import {pointWork,checkBackupSize} from '../field-flow.js';
import {recoveryNeeded,unchangedWorkspace} from '../cloud-store.js';
import {wallReviewKey,reviewRoom,roomFile,openRoomFile,surveyDrawings} from '../handoff.js';
import {bindPoint,wallFace,manualOverlay,validateKitchen} from '../kitchen.js';
import {targets,checklist} from '../site-media.js';
import {wallsFor,checkDistance} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {hindi} from '../field-language.js';

const steps=rectangleWalls(4000,3000).slice(0,1),walls=wallsFor(steps);
const survey={type:'survey',site:'Site A',scope:'wall',slab:3000,purpose:'kitchen'};
const face=wallFace(walls,0,[],survey);
const point=bindPoint({id:1,type:'water',label:'Water inlet',side:'right',vertical:'top',
  gap:600,offset:200,diameter:100,uid:'a'.repeat(32)},face);
const measured={...survey,ept:[point]};
const frontCheck=d=>reviewRoom(walls,[],d).some(c=>c.target==='front'&&c.blocking);
const memory=()=>({getItem(k){return this[k]??null;},setItem(k,v){this[k]=v;},removeItem(k){delete this[k];}});

test('continue a partial point with its own wall, reference, exact input and unit, outside the room file',()=>{
  const storage=memory(),first=pointWork(storage,'A'),other=pointWork(storage,'B');
  const draft={base:'wall1',side:'right',vertical:'top',fields:[{unit:'ft-in',text:'5 ft '},{unit:'mm',text:'0',mm:0}]};
  first.write(draft);
  assert.deepEqual(pointWork(storage,'A').read(),draft);
  assert.equal(other.read(),null);
  assert(!roomFile('Kitchen',[...steps,measured]).includes('5 ft '));
  first.write(null);assert.equal(pointWork(storage,'A').read(),null);
});
test('a second tab cannot replace or discard a newer draft, even if the writing tab hits quota',()=>{
  const storage=memory(),a=pointWork(storage,'A'),b=pointWork(storage,'A');
  a.write({text:'600.'});
  assert.throws(()=>b.write({text:'0'}),/changed/);
  assert.throws(()=>b.write(null),/changed/);
  storage.setItem=()=>{throw Error('quota');};
  assert.throws(()=>a.write({text:'30'}),/quota/);
  assert(a.current());assert.equal(pointWork(storage,'A').read().text,'600.');
});
test('unknown file counts, pending rooms and incomplete work prevent cleanup',()=>{
  const scan={pending:[],damaged:[]};
  assert.equal(recoveryNeeded(scan,0,[]),false);
  for(const args of [[null,0,[]],[scan,null,[]],[scan,2,[]],[{...scan,damaged:[1]},0,[]],
    [{...scan,pending:[1]},0,[]],[scan,0,[['x:ept-work','{}']]],[scan,0,[['x-pending-object','{}']]],[scan,0,[['x-pending-route','{}']]]])
    assert.equal(recoveryNeeded(...args),true);
  const store=memory();store['a:room']='1';store['b:room']='3';
  const snapshot=[['a:room','1']];
  assert(unchangedWorkspace(store,'a:',snapshot));
  store['a:room']='2';assert(!unchangedWorkspace(store,'a:',snapshot));
  store['a:room']='1';store['a:new']='3';assert(!unchangedWorkspace(store,'a:',snapshot));
});
test('backup size is measured in bytes and accepts older and larger drawings',()=>{
  for(const n of [1,2_000_000,2_000_001,8_000_000])assert.doesNotThrow(()=>checkBackupSize(n));
  assert.throws(()=>checkBackupSize(8_000_001),/8 MB/);
});
test('one generated front requires confirmation and no duplicate drawing',()=>{
  assert(frontCheck(survey));assert(frontCheck(measured));
  const approved={...measured,eptFrontChecked:wallReviewKey(walls,[],measured)};
  assert(approved.eptFrontChecked);assert(!frontCheck(approved));
  const copy=openRoomFile(roomFile('Kitchen',[...steps,approved])).actions.at(-1);
  assert(!frontCheck(copy));
  assert.deepEqual(surveyDrawings(walls,[],copy).map(v=>v.id),['plan','ept-0']);
  assert(frontCheck({...approved,slab:3400}));
  assert(frontCheck({...approved,ept:[{...point,gap:605}]}));
  assert(!frontCheck({...approved,ept:[{...point,uid:'b'.repeat(32)}]}));
  assert.equal(wallReviewKey(wallsFor(rectangleWalls(4000,3000)),[],approved),null);
  assert.equal(wallReviewKey(walls,[],{...approved,ept:[]}),null);
});
test('original manual drawings stay separate and only matching finished-floor geometry is overlaid',()=>{
  const v={wall:0,length:4000,height:3000,datum:'finished',items:[
    {shape:'box',label:'Meter',left:100,bottom:350,width:200,height:205},
    {shape:'run',label:'Pipe',left:1900,bottom:800,width:2150,height:700}]};
  const room={...measured,elevations:[v]};
  const before=JSON.stringify(room);
  const mirrored=manualOverlay({...face,winding:-1},v).fittings;
  assert.equal(mirrored[0].left,3700);
  assert.deepEqual([mirrored[1].left,mirrored[1].width],[2100,1850]);
  for(const change of [{datum:'raw'},{height:2950},{length:4200}])
    assert.deepEqual(manualOverlay(face,{...v,...change}),{separateFront:true});
  assert.deepEqual(surveyDrawings(walls,[],room).map(v=>v.id),['plan','ept-0','front-0']);
  assert.equal(wallReviewKey(walls,[],room),null);
  assert.equal(JSON.stringify(room),before);
});
test('right and top distances are to the nearest circular edge and a recreated point cannot inherit a photo',()=>{
  const list=p=>targets({walls,objects:[],details:{...measured,ept:[p]}});
  const [item]=list(point);
  assert.match(item.position,/Left 3300 mm .*Right 600 mm .*Floor 2700 mm .*Top 200 mm .*Ø 100 mm/);
  const photo=[{kind:'photo',target:item.key,fingerprint:item.fingerprint}];
  assert.equal(checklist(list(point),photo).done,1);
  assert.equal(checklist(list({...point,gap:601}),photo).done,0);
  assert.equal(checklist(list({...point,uid:'b'.repeat(32)}),photo).done,0);
  assert.throws(()=>validateKitchen({...survey,ept:[point,{...point,id:2}]}),/point list/);
  assert.doesNotThrow(()=>validateKitchen({...survey,ept:[{...point,uid:undefined}]}));
});
test('instrument step is informational, never a hidden acceptance threshold',()=>{
  const ws=wallsFor(rectangleWalls(4100,3500));
  const reading={from:0,to:2,mm:5391,resolution:1};
  const result=checkDistance(ws,reading);
  assert.equal(result.difference,.27);
  assert.match(result.text,/5390.73 mm .*difference 0.27 mm .*resolution 1 mm/);
  assert.match(hindi(result.text),/अंतर 0.27 mm/);
  assert(reviewRoom(ws,[],{...survey,scope:'room',checks:[reading]}).some(c=>c.blocking&&c.target==='check'));
  for(const resolution of [-1,0,Infinity,'1'])assert.throws(()=>checkDistance(ws,{...reading,resolution}));
});
