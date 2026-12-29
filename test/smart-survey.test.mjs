import test from 'node:test';
import assert from 'node:assert/strict';
import {snapPlacement,wallsFor,levels,addFeature} from '../model.js';
import {reviewRoom} from '../handoff.js';
import {rectangleWalls} from '../curves.js';

const walls=wallsFor(rectangleWalls(5000,4000));
const item={type:'feature',kind:'Column',wall:0,span:400,width:400,run:2308,gap:1790,side:1,positionSource:'placed on plan'};
const snap=(f,objects=[],t=15,edges=walls)=>snapPlacement(edges,objects,f,t);

test('centres and corners use drawing units, leave input and measurement status unchanged',()=>{
  const {feature,guides}=snap(item);
  assert.deepEqual([feature.run,feature.gap,guides.length],[2300,1800,2]);
  assert.equal(item.run,2308);
  assert.equal(feature.positionSource,'placed on plan');
  const corner=snap({...item,run:4590,gap:7}).feature;
  assert.deepEqual([corner.run,corner.gap],[4600,0]);
  assert.equal(snap(item,[],5).feature,item);
  assert.equal(snap({...item,rotation:90}).guides.length,0);
});

test('edge, centre and equal-gap alignment work across host walls',()=>{
  const a={...item,run:500,gap:720},b={...a,run:2500};
  const {feature,guides}=snap({...a,run:1511,gap:726},[a,b]);
  assert.deepEqual([feature.run,feature.gap],[1500,720]);
  assert.ok(guides.some(g=>g.label==='Equal gaps'));
  const across=snap({...a,run:907,gap:1500},[{...a,wall:3,run:2200,gap:500}]);
  assert.equal(across.feature.run,900);
  assert.ok(across.guides.some(g=>g.label==='Aligned edges'));
  const centre=snap({...a,span:200,run:603,gap:1500},[a]);
  assert.equal(centre.feature.run,600);
});

test('a centred opening cannot overlap a neighbour, a full run only changes its gap',()=>{
  const door={kind:'Door',wall:0,span:1000,run:2010};
  const adjacent={...door,run:1005};
  const {feature}=snap(door,[adjacent]);
  assert.doesNotThrow(()=>addFeature(walls,[adjacent],feature));
  assert.equal(feature.run,2010);
  assert.equal(snap(door).feature.run,2000);
  const beam={...item,kind:'Beam',run:0,span:5000,fitWall:true,gap:5};
  assert.deepEqual(snap(beam).feature,{...beam,gap:0});
});

test('alignment follows a tilted reference and does not project through a recess',()=>{
  const tilted=wallsFor([{angle:30,length:5000,rise:0}]);
  const f=snap({...item,gap:11},[],15,tilted).feature;
  assert.deepEqual([f.run,f.gap],[2300,0]);
  const l=wallsFor([5000,2000,2000,2000,3000,4000].map((length,i)=>({angle:[0,90,180,90,180,270][i],length,rise:0})));
  const g=snap({...item,run:1303,gap:2800},[],15,l);
  assert.equal(g.feature.run,1300);
  assert.equal(snap({...item,run:3500,gap:1594},[],15,l).feature.gap,1600);
});

test('floor reading supplies clearance, optional thickness stays distinct from a drop',()=>{
  for(const kind of ['Beam','Duct','Girder','Grille','Other']){
    const f={...item,kind,positionSource:'measured offsets',heightReading:{from:'floor',mm:2600}};
    const checks=reviewRoom(walls,[f],{slab:3000});
    assert.deepEqual(checks.flatMap(c=>c.missing.map(m=>m.field)),kind==='Duct'?['depth']:[]);
    assert.match(levels(f,3000),/drop below slab 400 mm/);
    assert.doesNotMatch(levels(f,null),/depth unmeasured|400 mm/);
    assert.equal(reviewRoom(walls,[{...f,depth:410}],{slab:3000})[0].blocking,true);
    assert.equal(f.depth,undefined);
  }
  assert.equal(reviewRoom(walls,[{...item,kind:'Stair'}],{slab:3000})[0].missing[0].field,'position');
});

import {routeChain,remainingRun,rebuildRoutes} from '../model.js';
import {openRoomFile,roomFile} from '../handoff.js';

const service={type:'feature',kind:'Duct',section:'rect',wall:0,uid:'start',approximate:true,
  drop:300,heightReading:{from:'slab',mm:300},positionSource:'placed on plan',
  route:{start:{x:0,y:1350},angle:0,width:240,length:90,turn:0,radius:null}};
const turnList=[1,0,-1,0].map((turn,i)=>({turn,uid:'part'+i,value:[50,1870,85,2460][i]}));
test('mixed turns derive the next start, tangent and width without entering corners',()=>{
  const chain=routeChain(service,turnList);
  assert.deepEqual(chain.map(o=>o.route.angle),[0,0,90,90,0]);
  assert.ok(Math.abs(chain[4].route.start.x-465)<1e-7);
  assert.equal(chain[4].route.start.y,3595);
  assert.ok(chain.every(o=>o.approximate&&o.drop===300&&o.route.width===240));
  assert.equal(chain[4].positionSource,'connected section');
  const actions=[{type:'survey',site:'Route test',slab:3200},...rectangleWalls(5000,4000),...chain];
  const copy=openRoomFile(roomFile('Route',actions)).actions.filter(a=>a.route);
  assert.deepEqual(copy,JSON.parse(JSON.stringify(chain)));
  copy[0].route.length+=90;
  assert.ok(Math.abs(rebuildRoutes(copy).at(-1).route.start.x-555)<1e-7);
});
test('a level change or taper carries forward independently from earlier readings',()=>{
  const chain=routeChain({...service,route:{...service.route,endWidth:140}},
    [{...turnList[0],level:400},...turnList.slice(1)]);
  assert.deepEqual(chain.map(f=>f.drop),[300,400,400,400,400]);
  assert.equal(chain[1].route.width,140);
  assert.equal(chain[0].heightReading.mm,300);
  assert.throws(()=>routeChain(service,[{...turnList[0],value:0}]),/radius/);
  assert.throws(()=>routeChain(service,[{...turnList[1],level:NaN}]),/reading/);
});
test('remaining length stops at a flush wall and refuses an end crossing a step',()=>{
  const room=wallsFor([3150,855,755,7603,3905,8458].map((length,i)=>({length,rise:0,angle:[0,90,0,90,180,270][i]})));
  const r={...service.route,start:{x:1900,y:5020},width:750};
  assert.equal(remainingRun(room,room[0],r),2005);
  assert.equal(remainingRun(room,room[0],{...r,angle:180}),1900);
  assert.throws(()=>remainingRun(room,room[0],{...r,start:{x:1900,y:855}}),/step/);
  assert.throws(()=>remainingRun(room,room[0],{...r,angle:30}),/tilted/);
  assert.throws(()=>remainingRun(room,room[0],{...r,start:{x:-100,y:5020}}));
});
test('a wall endpoint follows edits to the previous length and the room',()=>{
  const walls=wallsFor(rectangleWalls(5000,4000));
  const chain=routeChain(service,[{uid:'end',value:NaN,turn:0,toWall:true}],walls);
  assert.equal(chain[1].route.length,4910);
  chain[0].route.length=1000;
  assert.equal(rebuildRoutes(chain,walls)[1].route.length,4000);
  assert.equal(rebuildRoutes(chain,wallsFor(rectangleWalls(6000,4000)))[1].route.length,5000);
});

import {slabAreas,resizeArea,routeStop,nearbyEnds,nearestFace,wallEquivalent,obstacleClearances,setWallGap} from '../model.js';
import {surveyChecks} from '../handoff.js';
test('one local slab can serve a beam and linked pipes without changing the independent underside check',()=>{
  const area={localSlab:3266,slabArea:'Area 1'};
  const members=[{...item,...area,kind:'Beam',drop:400,underside:2872},
    ...routeChain({...service,...area,kind:'FirePipe'},turnList)];
  assert.equal(slabAreas(members).get('Area 1').count,6);
  const actions=[{type:'survey',site:'Area test',slab:3262},...rectangleWalls(5000,4000),...members,item];
  const next=resizeArea(actions,'Area 1',3300);
  assert.equal(next[0].slab,3262);
  assert.equal(next.at(-1).localSlab,undefined);
  assert.equal(next[5].underside,2872);
  assert.equal(next[6].drop,300);
  assert.equal(next.at(-2).localSlab,3300);
  assert.equal(members[0].localSlab,3266);
  const reopened=openRoomFile(roomFile('Area',next)).actions;
  assert.equal(slabAreas(reopened).get('Area 1').mm,3300);
  assert.throws(()=>resizeArea(next,'Area 1',-1));
  next[5].localSlab=3100;
  assert.throws(()=>openRoomFile(roomFile('Area',next)),/different heights/);
});
test('nearest object measures along the chosen wall guide and rejects unrelated, angled and rounded shapes',()=>{
  const near={...item,run:1000},far={...item,run:50};
  const others=[{...near,shape:'round',run:1500},{...near,gap:0,run:1600},{...near,rotation:5,run:1600},far,near,item];
  const left=f=>obstacleClearances(walls,others,f).gaps.find(g=>g.side==='Left');
  const target=nearestFace(walls,others,left(item),item);
  assert.equal(target.object,near);
  assert.equal(target.mm,908);
  const next=setWallGap(walls,others,item,'Left',wallEquivalent(left(item),target,50));
  assert.equal(next.run,1450);
  assert.equal(nearestFace(walls,others,left(next),item).mm,50);
  assert.equal(nearestFace(walls,others.slice(0,3),left(next)),null);
});
test('route stops at the closest full-width object, not a partial intersection or another room',()=>{
  const f={...item,gap:1200};
  const targets=[{...f,gap:1400,run:200},{...f,run:800},{...f,run:1200}];
  assert.equal(routeStop(walls,targets,walls[0],service.route).mm,800);
  assert.throws(()=>routeStop(walls,[{...f,run:5600}],walls[0],service.route));
  const chain=routeChain(service,[{turn:0,value:350,uid:'second'}]);
  assert.equal(nearbyEnds(walls,chain,{x:90,y:1350},10).length,0);
  assert.equal(nearbyEnds(walls,chain,{x:443,y:1350},10)[0].index,1);
});
test('a measured return mismatch survives opening a file and points to the correct wall',()=>{
  const steps=rectangleWalls(5000,4000);
  steps[2].siteLength=5025;
  const copy=openRoomFile(roomFile('Return',steps)).actions;
  const check=surveyChecks(wallsFor(copy),[],{slab:3262}).find(c=>c.field==='length');
  assert.ok(check.blocking&&check.wall===2);
  assert.match(check.text,/25 mm/);
});
