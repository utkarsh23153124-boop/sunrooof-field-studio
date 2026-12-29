import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor} from '../model.js';
import {surveyChecks,surveyGuide,surveyRevision} from '../handoff.js';

const walls=wallsFor(rectangleWalls(5000,4000));
const room={type:'survey',site:'Lab',slab:3000};
const window={type:'feature',kind:'Window',wall:1,span:900,run:100,positionSource:'measured offsets'};
const beam={...window,kind:'Beam',side:1,width:300,gap:500};
const guide=(objects=[],details=room,edges=walls)=>surveyGuide(edges,objects,surveyChecks(edges,objects,details));
const rows=g=>g.sections.flatMap(s=>s.items);

test('each missing measurement has a destination even with repeated names on the same wall',()=>{
  const objects=[beam,window,{...beam,run:1800,depth:200}];
  const start=guide(objects);
  assert.equal(start.pending,4);
  assert.equal(start.blocking,4);
  assert.equal(start.sections.length,2);
  assert.deepEqual(rows(start).filter(i=>i.index===1).map(i=>i.field),['height','sill']);
  assert.deepEqual(rows(start).filter(i=>i.index===2).map(i=>i.field),['drop']);
  assert.match(rows(start).find(i=>i.index===2).context,/#3 · W2/);
  assert.equal(guide([beam,{...window,sill:0},objects[2]]).pending,3);
});

test('editing a height or object renews inventory confirmation without inventing readings',()=>{
  const objects=[{...beam,depth:250,drop:320},{...window,height:1500,sill:750}];
  const checked={...room,confirmed:surveyRevision(walls,objects,room)};
  assert.equal(guide(objects,checked).pending,0);
  assert.equal(guide(objects,checked).needsConfirmation,false);
  assert.equal(guide(objects,{...checked,slab:3200}).needsConfirmation,true);
  assert.equal(guide([objects[0],{...objects[1],height:1400}],checked).needsConfirmation,true);
  const conflict=guide([{...objects[0],underside:2700}],checked);
  assert.equal(conflict.blocking,1);
  assert.equal(rows(conflict)[0].field,'underside');
});

test('old rooms, open boundaries, approximate walls and diagonal checks keep distinct correction targets',()=>{
  const edges=walls.slice(0,3).map((w,i)=>({...w,approximate:i===1}));
  const g=guide([],{...room,slab:null,checks:[{from:0,to:2,mm:6200}]},edges);
  assert.equal(g.blocking,3);
  assert.deepEqual(rows(g).map(i=>i.field??i.target),['boundary','heightRef','check','approximate']);
  assert.equal(rows(g).at(-1).wall,1);
  assert.equal(guide([],{...room,checks:[{from:0,to:2,mm:6403.124}]}).pending,0);
});

test('beam links, AC, bends, fixture diameter and wall offsets have independent prompts',()=>{
  const objects=[{...beam,kind:'AC'}, {...beam,depth:250,drop:300,fitWall:true,positionSource:'wall extent'},
    {...beam,kind:'Fan',width:0,span:0,pointOnly:true,heightReading:{from:'beam',beam:'removed',mm:10}},
    {...beam,kind:'Duct',depth:250,drop:400,route:{unknownBend:true}}];
  const list=rows(guide(objects));
  assert.equal(list.find(i=>i.index===0).text,'Floor to bottom of AC');
  assert.equal(list.find(i=>i.index===1).field,'offset');
  assert.ok(list.some(i=>i.index===2&&i.target==='height'&&i.blocking));
  assert.ok(list.some(i=>i.index===2&&i.field==='width'));
  assert.equal(list.find(i=>i.index===3).field,'bend');
});

test('a fitted beam snapped to the wall asks for the gap once until confirmed',()=>{
  const fitted={...beam,wall:2,run:0,span:5000,width:200,drop:620,gap:0,fitWall:true,positionSource:'placed on plan'};
  assert.deepEqual(rows(guide([fitted])).map(i=>i.field),['offset']);
  assert.equal(guide([{...fitted,positionSource:'wall extent',clearanceMeasured:true}]).pending,0);
});
