import test from 'node:test';
import assert from 'node:assert/strict';
import {drawnRoute, snapDrawnEnd, obstacleClearances, routeKinds, routeTapeLength, routePoint, routeLength, rebuildRoutes, wallsFor} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile} from '../handoff.js';

const room=rectangleWalls(3200,2400),walls=wallsFor(room);
const base={type:'feature',kind:'ACPipe',wall:0,route:{width:120,start:{x:0,y:540}},
  heightReading:{from:'floor',mm:2700},positionSource:'measured offsets'};
const legs=[{angle:0,value:1200,uid:'first'},{angle:90,value:1200,uid:'second'},{angle:0,toWall:true,value:null,uid:'last'}];
test('mobile Ø300 two bends, 39 mm overshoot attaches to W2 despite sideways drift',()=>{
  const steps=rectangleWalls(5000,5000),w=wallsFor(steps);
  const source={...base,wall:3,route:{width:300,start:{x:3438,y:0}}};
  const trial=[{uid:'a',angle:0,value:2000},{uid:'b',angle:270,value:500},{uid:'c',angle:0,value:2739}];
  const gaps=f=>obstacleClearances(w,[],f).gaps.map(g=>Math.round(g.mm));
  assert.deepEqual(gaps(drawnRoute(source,trial,w).at(-1)),[2450,-39,612,4088]);
  const stop=snapDrawnEnd(source,trial,w,{x:5039,y:2400},16/.085);
  assert.ok(stop?.toWall);
  assert.equal(trial.at(-1).value,2739);
  const chain=drawnRoute(source,[...trial.slice(0,-1),stop],w);
  const final=openRoomFile(roomFile('Mobile turns',[...steps,...chain])).actions.at(-1);
  assert.deepEqual(gaps(final),[2450,0,612,4088]);
  assert.equal(final.route.length,2550);
  assert.equal(routeTapeLength(final.route),2700);
  assert.ok(final.route.toWall);
});
test('wall stops work from all directions, respect zoom tolerance and disabled snap',()=>{
  for(const [angle,x,y] of [[0,3200,500],[90,1600,2400],[180,0,500],[270,1600,0]]){
    const source={...base,route:{width:100,start:{x:1600,y:500}}};
    const trial=[{angle,value:100,uid:'run'}];
    const near={x:x+5,y:y+5};
    assert.ok(snapDrawnEnd(source,trial,walls,near,9)?.toWall);
    assert.equal(snapDrawnEnd(source,trial,walls,near,3),null);
    assert.equal(snapDrawnEnd(source,trial,walls,{x,y},0),null);
    assert.equal(snapDrawnEnd(source,trial,walls,{x:1000,y:1000},9),null);
  }
});
const tip=list=>{
  const r=list.at(-1).route;
  const p=routePoint(r,routeLength(r));
  return [p.x,p.y].map(Math.round);
};
test('AIPL two-turn sketch uses visible gaps and keeps all legs and heights on reopen',()=>{
  const steps=rectangleWalls(6000,5000);
  for(const kind of routeKinds){
    const route=drawnRoute({...base,kind,route:{start:{x:0,y:1350},width:240}},
      legs.map((leg,i)=>({...leg,toWall:false,value:[140,2005,2545][i]})),wallsFor(steps));
    const saved=openRoomFile(roomFile('AIPL turns',[...steps,...route])).actions.slice(-5);
    assert.deepEqual(saved.map(f=>f.route.turn),[0,1,0,-1,0]);
    assert.deepEqual(saved.filter(f=>!f.route.turn).map(f=>routeTapeLength(f.route)),[140,2005,2545]);
    assert.ok(saved.every(f=>f.heightReading.mm===2700));
    assert.ok(saved[1].route.autoBend&&saved[3].route.autoBend);
    assert.deepEqual(tip(saved),[2925,3595]);
  }
});
test('editing a gap or resizing the room keeps a wall end attached, undo drops its turn',()=>{
  const first=drawnRoute(base,legs,walls);
  assert.ok(Math.abs(routeTapeLength(first.at(-1).route)-1880)<1e-7);
  const edited=drawnRoute(base,[{...legs[0],value:1100},...legs.slice(1)],walls);
  assert.deepEqual(tip(edited),[3200,1860]);
  assert.ok(Math.abs(routeTapeLength(edited.at(-1).route)-1980)<1e-7);
  const resized=rebuildRoutes(edited,wallsFor(rectangleWalls(4000,2400)));
  assert.deepEqual(tip(resized),[4000,1860]);
  assert.equal(drawnRoute(base,legs.slice(0,-1),walls).length,3);
  assert.equal(drawnRoute(base,legs.slice(0,1),walls)[0].route.length,1200);
  assert.deepEqual(tip(drawnRoute(base,[legs[2]],walls)),[3200,540]);
});
test('direct sketch rejects reversals, missing distances and extension through a wall',()=>{
  const run=leg=>drawnRoute(base,[legs[0],{...legs[1],...leg}],walls);
  assert.throws(()=>run({angle:180}),/back over/);
  assert.throws(()=>run({angle:37}),/direction/);
  assert.throws(()=>run({value:NaN}),/measured/);
  assert.throws(()=>drawnRoute(base,[legs[2],legs[0]],walls),/connection/);
  assert.equal(run({angle:0}).length,2);
  assert.deepEqual(drawnRoute(base,[],walls),[]);
});
