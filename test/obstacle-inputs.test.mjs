import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue,levels,wallsFor,equalGaps,repeatFeature,routeChain,routeKinds,syncRoomLevel} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';

const site={type:'survey',site:'Test',slab:3200}, steps=rectangleWalls(6000,4000),walls=wallsFor(steps);
const base={type:'feature',wall:0,width:350,span:400,gap:0,run:100,side:1,positionSource:'measured offsets'};
const saved=(f,details=site)=>openRoomFile(roomFile('Test',[details,...steps,f])).actions.at(-1);
test('checklist requires opening sizes, window sill, overhead levels and rectangular duct depth',()=>{
  assert.equal(Object.keys(catalogue).length,34);
  for(const kind of Object.keys(catalogue)){
    const f={...base,kind};
    if(kind==='WallFace')f.ends=[{x:100,y:0},{x:500,y:0}];
    if(kind==='Ceiling')f.ceilingRole='level';
    const fields=reviewRoom(walls,[f],site).flatMap(i=>i.missing?.map(m=>m.field)||[]);
    const optional=['Stair','Lift','Pool','WallFace'].includes(kind);
    const special={Window:['height','sill'],WallCutout:['height','topDrop'],Duct:['drop','depth']};
    assert.deepEqual(fields,special[kind]??(optional?[]:['Door','Opening','Partition','Wardrobe','Column'].includes(kind)?['height']:['drop']),kind);
    if(optional)assert.doesNotMatch(levels(f,site.slab),/unmeasured/);
  }
  assert.ok(reviewRoom(walls,[{...base,kind:'Window',height:2600,sill:900}],site).some(i=>i.blocking));
});
test('full-height links follow site revisions and copies, independent readings remain independent',()=>{
  for(const kind of ['Column','Wardrobe','Partition']){
    const linked=syncRoomLevel({...base,kind,roomLevel:'full'},site);
    assert.equal(linked.height,3200);
    const copies=repeatFeature(walls,[linked],linked,equalGaps(100,3),false);
    assert.deepEqual(copies.map(f=>f.run),[600,1100,1600]);
    assert.equal(saved(copies[1],{...site,slab:2950}).height,2950);
    assert.equal(saved({...base,kind,height:2400}).height,2400);
    assert.equal(saved({...base,kind}).height,undefined);
  }
  for(const count of [NaN,0,1.5,101])assert.throws(()=>equalGaps(100,count));
  assert.throws(()=>equalGaps(-1,2));
});
test('flush fixtures follow the named surface only, keep independent floor readings',()=>{
  for(const kind of ['AC','Grille','Detector','Sprinkler','Trapdoor','Ceiling']){
    const fixture={...base,kind,roomLevel:'ceiling'};
    const room={...site,slab:null,overhead:{ref:'ceiling',mm:2900}};
    const f=saved(fixture,room);
    assert.deepEqual(f.heightReading,{from:'floor',mm:2900});
    assert.equal(saved(f,{...room,overhead:{ref:'ceiling',mm:2980}}).heightReading.mm,2980);
    const detached=saved(f,site);
    assert.equal(detached.heightReading,null);
    assert.equal(detached.roomLevel,undefined);
    assert.ok(reviewRoom(walls,[detached],site).some(i=>i.missing?.some(m=>m.field==='drop')));
    assert.equal(saved({...base,kind,heightReading:{from:'floor',mm:2500}}).heightReading.mm,2500);
  }
});
test('routes keep the same width and reference across bends, allow a new height',()=>{
  for(const kind of routeKinds){
    const root={...base,kind,uid:'a',heightReading:{from:'floor',mm:2600},route:{start:{x:100,y:500},angle:0,width:100,turn:0,length:500}};
    const route=routeChain(root,[{uid:'b',turn:1,value:80},{uid:'c',turn:0,value:600,level:2470}],walls);
    const objects=openRoomFile(roomFile('Test',[site,...steps,...route])).actions.slice(-3);
    assert.deepEqual(objects.map(f=>f.heightReading.mm),[2600,2600,2470]);
    assert.deepEqual(objects.map(f=>f.route.width),[100,100,100]);
  }
});
import {roomOutline,footprint} from '../model.js';
test('whole ceiling copies the room including a curve and a tilted face',()=>{
  const w=wallsFor([{length:3000,angle:90,rise:200},{length:4000,angle:0,rise:0},{length:3500,angle:270,rise:0},{derived:true}]);
  const area=roomOutline(w);
  assert.equal(area.outline[0].rise,200);
  footprint(w[area.wall],area).forEach((p,i)=>assert.ok(Math.hypot(p.x-w[i].start.x,p.y-w[i].start.y)<1e-6));
  assert.throws(()=>roomOutline(w.slice(0,3)),/Close/);
});
