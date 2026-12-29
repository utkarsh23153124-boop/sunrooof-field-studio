import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {sketchWall,followSketchAlignment,closingWall,sketchFootprint,resizeSketch,adjacentSpan,drawnRoute,routeHeightGroups,wallsFor} from '../model.js';
import {roomFile,openRoomFile,surveyGuide,surveyChecks} from '../handoff.js';

const room=rectangleWalls(4000,3000),ws=wallsFor(room);
const details={type:'survey',site:'',slab:3200};
const pending=(walls,objects,survey=details)=>surveyGuide(walls,objects,surveyChecks(walls,objects,survey)).sections.flatMap(s=>s.items);

test('sketch follows a corrected first wall without changing a measured opposite side',()=>{
  const steps=[];
  for(const [angle,length] of [[0,2800],[90,1450],[180,2805]])steps.push(sketchWall(steps,angle,length,20));
  steps.push(closingWall(wallsFor(steps).at(-1).end));
  assert.deepEqual(pending(wallsFor(steps),[]).filter(i=>i.field==='approximate').map(i=>i.wall),[0,1]);
  const resized=followSketchAlignment([...room.slice(0,2),...steps.slice(2)]);
  assert.deepEqual(resized.map(w=>w.length),[4000,3000,4000,3000]);
  assert.equal(resized[2].approximate,false);
  assert.equal(sketchWall(room.slice(0,2),180,3999,10).approximate,false);
  const manual=followSketchAlignment([...resized.slice(0,2),{...room[2],length:3800},resized[3]]);
  assert.equal(manual[2].length,3800);
  assert.ok(manual[3].length>3000);
  assert.throws(()=>sketchWall([room[0]],180,200));
});

test('openings and rough objects follow their wall until independently measured',()=>{
  const door=sketchFootprint(ws,[],'Door',{x:3800,y:1},{x:2900,y:5},10);
  assert.deepEqual([door.wall,door.run,door.span],[0,2900,900]);
  const small=wallsFor(rectangleWalls(2000,1500));
  const f=resizeSketch(door,ws,small);
  assert.deepEqual([f.run,f.span,f.approximate],[1450,450,true]);
  const measured={...door,positionSource:'measured offsets'};
  assert.equal(resizeSketch(measured,ws,small),measured);
  const column={...sketchFootprint(ws,[],'Column',{x:1000,y:1},{x:1300,y:500},20),roomLevel:'full'};
  const copy=openRoomFile(roomFile('Room',[...room,details,column])).actions.at(-1);
  assert.deepEqual([copy.height,copy.gap,copy.width,copy.approximate],[3200,0,500,true]);
  assert.deepEqual(pending(ws,[copy]).filter(x=>x.target==='object').map(x=>x.field),['approximate']);
  assert.equal(pending(ws,[copy]).find(x=>x.field==='approximate').blocking,true);
});

test('unknown marks survive transfer, block finish and have no inferred footprint',()=>{
  const site={...details,marks:[{x:520,y:820,label:'Check fitting'}]};
  const file=roomFile('Room',[...room,site]);
  assert.equal(JSON.parse(file).version,7);
  const copy=openRoomFile(file).actions.at(-1);
  assert.deepEqual(copy,site);
  assert.equal(pending(ws,[],copy).find(i=>i.target==='mark').blocking,true);
  assert.throws(()=>openRoomFile(file.replace('"x": 520','"x": null')),/marks/);
});

test('wall span picks up a neighbouring face with non-enumerable touch coordinates',()=>{
  const beam={kind:'Beam',wall:0,run:0,span:4000,width:300,gap:1200,side:1};
  const point=Object.create({x:1900,y:1114});
  assert.equal(adjacentSpan(ws,[beam],'Partition',point,150,false,30).touching,beam);
  assert.equal(adjacentSpan(ws,[beam],'Partition',point,150,false,5),null);
});

test('a bent route needs only its rough straight distances and one shared height if level',()=>{
  const base={type:'feature',kind:'ACPipe',wall:0,route:{width:120,start:{x:0,y:540}},positionSource:'placed on plan'};
  const legs=[{angle:0,value:1200,uid:'first',sketch:true},{angle:90,value:1200,uid:'second',sketch:true},{angle:0,toWall:true,value:null,uid:'last'}];
  const chain=drawnRoute(base,legs,ws);
  assert.equal(chain.length,5);
  assert.deepEqual(chain.filter(s=>s.approximate).map(s=>s.uid),['first','second']);
  assert.equal(pending(ws,chain).filter(i=>i.field==='drop').length,1);
  assert.equal(routeHeightGroups(chain).get(chain[0]).length,5);
  chain[2].drop=200;
  assert.equal(routeHeightGroups(chain).get(chain[0]).length,2);
  assert.equal(pending(ws,chain).filter(i=>i.field==='drop').length,2);
  chain[4].localSlab=3100;
  assert.equal(routeHeightGroups(chain).get(chain[3]).length,1);
});
