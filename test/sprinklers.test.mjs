import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor,geometry,exportDxf,addFeature,drawnRoute,validateSprinklers,sprinklerMark,sprinklerIssue,straightFrame} from '../model.js';
import {roomFile,openRoomFile,reviewRoom,surveyGuide} from '../handoff.js';

const room=rectangleWalls(7200,5000),walls=wallsFor(room);
const details={type:'survey',site:'Test',slab:3400};
const head={type:'pendent',level:2850,branch:0,offset:0,facing:1,checked:true};
const pipe={type:'feature',kind:'FirePipe',wall:0,run:400,span:6400,width:100,gap:1350,side:1,drop:400,positionSource:'measured offsets',
  sprinklers:[{...head,station:1000,fromEnd:false},{...head,station:3250,fromEnd:false,type:'upright',level:3200},
    {...head,station:1200,fromEnd:true,offset:900,branch:1,level:2800}]};
const point={type:'feature',kind:'Sprinkler',pointOnly:true,wall:1,run:3450,side:1,width:0,span:0,gap:0,positionSource:'measured offsets',
  sprinklers:[{...head,type:'sidewall'}]};
const objects=[pipe,point,...['recessed','concealed'].map((type,i)=>({...point,wall:2,run:5400-2300*i,gap:1300,sprinklers:[{...head,type}]}))];
test('five types and offset branch survive editable save, reload and DXF export',()=>{
  const file=roomFile('All heads',[details,...room,...objects]);
  assert.equal(JSON.parse(file).version,9);
  assert.deepEqual(openRoomFile(file).actions.slice(-4),objects);
  assert.deepEqual(reviewRoom(walls,objects,details).filter(i=>i.target==='sprinkler'),[]);
  const scene=geometry(room,objects,3400),dxf=exportDxf(scene);
  assert.equal(scene.paths.filter(p=>p.headPoint).length,6);
  assert.equal(scene.paths.filter(p=>p.branch).length,1);
  assert.doesNotMatch(dxf,/NaN|undefined|Infinity/);
  for(const type of ['Pendent','Upright','Sidewall','Recessed','Concealed'])assert.ok(dxf.includes(type+' sprinkler'));
});
test('perpendicular branch measured from pipe edge follows shift, rotation and end edits',()=>{
  const h=pipe.sprinklers[2],mark=sprinklerMark(walls,pipe,h);
  assert.deepEqual(mark.base,{x:5600,y:1450});
  assert.deepEqual(mark.p,{x:5600,y:2350});
  const turned={...pipe,run:4000,gap:500,rotation:90,span:4200};
  const after=sprinklerMark(walls,turned,h);
  assert.equal(after.station,3000);
  assert.ok(Math.abs(after.p.x-3000)<1e-6&&Math.abs(after.p.y-3500)<1e-6);
  assert.equal(sprinklerMark(walls,point,point.sprinklers[0]).facing,180);
});
test('invalid branch, type, duplicate centre, position, height and crossing are detected',()=>{
  const h=pipe.sprinklers[0];
  for(const change of [{station:-2},{station:7000},{level:NaN},{branch:1,offset:-100},{type:'unknown'}])
    assert.throws(()=>addFeature(walls,[],{...pipe,sprinklers:[{...h,...change}]}));
  assert.throws(()=>validateSprinklers(walls,{...pipe,sprinklers:[h,h]}),/Two heads/);
  assert.match(sprinklerIssue(walls,pipe,{...h,branch:-1,offset:1800},3400),/outside/);
  assert.match(sprinklerIssue(walls,pipe,{...h,level:3600},3400),/slab/);
  const f={...pipe,sprinklers:[{...h,checked:false,level:null}]};
  const checks=reviewRoom(walls,[f],details);
  assert.equal(checks.find(c=>c.target==='sprinkler').headIndex,0);
  assert.match(JSON.stringify(surveyGuide(walls,[f],checks)),/position and height/);
});
test('a routed pipe supports straight legs, without placing on the bend',()=>{
  const route=drawnRoute({type:'feature',kind:'FirePipe',wall:0,route:{width:100,start:{x:0,y:1000}},drop:400},
    [{angle:0,value:3000,uid:'leg'},{angle:90,value:2200,uid:'return'}],walls);
  assert.ok(straightFrame(walls,route[0]).L<3000);
  assert.doesNotThrow(()=>addFeature(walls,[],{...route[2],sprinklers:[pipe.sprinklers[0]]}));
  assert.throws(()=>addFeature(walls,[],{...route[1],sprinklers:[pipe.sprinklers[0]]}),/straight/);
});
