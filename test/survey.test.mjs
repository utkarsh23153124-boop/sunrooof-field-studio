import test from 'node:test';
import assert from 'node:assert/strict';
import {checkStraightBoundary, wallsFor, addFeature, geometry, exportDxf, closingWall, clearanceMm} from '../model.js';
import {decodeDraft, readRooms} from '../survey-storage.js';

const wall=(angle,length,rise=0)=>({type:'wall',angle,length,rise});
const rectangle=[wall(0,4000),wall(90,3000),wall(180,4000),wall(270,3000)];
const door={type:'feature',kind:'Door',wall:0,span:500,run:200};
const key='sunrooof-field-v1';

test('a rectangular and a stepped perimeter can close at their starting point',()=>{
  checkStraightBoundary(wallsFor(rectangle));
  const steps=[wall(0,4000),wall(90,500),wall(180,500),wall(90,2500),wall(180,3500)];
  steps.push(closingWall(wallsFor(steps).at(-1).end));
  const walls=wallsFor(steps);
  assert.deepEqual(walls.at(-1).end,{x:0,y:0});
  checkStraightBoundary(walls);
});
test('retraced, crossing and non-adjacent touching walls are flagged',()=>{
  for(const sketch of [
    [wall(0,4000),wall(180,100)],
    [wall(0,4000),wall(90,2000),wall(180,2000),wall(270,3000)],
    [wall(0,4000),wall(90,2000),wall(180,2000),wall(270,2000)],
  ])assert.throws(()=>checkStraightBoundary(wallsFor(sketch)),/cross or overlap/);
});
test('door leaves a measured break and touching openings may share a jamb',()=>{
  const walls=wallsFor(rectangle);
  assert.equal(clearanceMm('20 cm'),door.run);
  const window={...door,kind:'Window',run:700};
  addFeature(walls,[door],window);
  assert.throws(()=>addFeature(walls,[door],{...window,run:699}),/overlaps/);
  const edges=geometry(rectangle,[door,window]).paths.slice(0,2);
  assert.deepEqual(edges.map(e=>e.points.map(p=>p.x)),[[0,200],[1200,4000]]);
});
test('DXF preserves literal object names, mm units, circles and signed arcs',()=>{
  const shapes=[wall(0,3000,500),wall(90,3200),wall(180,3000,-500)];
  const column={type:'feature',kind:'Column',name:"C $& $$ $` $'",shape:'round',wall:1,span:250,width:250,gap:200,run:500,side:1};
  const dxf=exportDxf(geometry(shapes,[column]));
  assert.equal(dxf.split('\nENTITIES\n').length,2);
  assert.ok(dxf.includes(column.name));
  assert.match(dxf,/\$INSUNITS\n\s*70\n4\n/);
  assert.match(dxf,/\nCIRCLE\n/);
  assert.match(dxf,/42\n0\.333/);
  assert.match(dxf,/42\n-0\.333/);
});
test('legacy surveys and valid undo points survive a reload',()=>{
  const actions=[...rectangle,door];
  assert.deepEqual(decodeDraft(JSON.stringify(actions)).actions,actions);
  assert.deepEqual(decodeDraft(JSON.stringify({actions,history:[null,rectangle]})).history,[rectangle]);
  assert.deepEqual(decodeDraft(null),{actions:[],history:[]});
});
test('unreadable room drafts and dangling feature references are detected',()=>{
  for(const input of ['{','null',JSON.stringify({actions:[door],history:[]})])assert.throws(()=>decodeDraft(input));
});
test('invalid current room falls back to a listed room, corrupt room lists are detected',()=>{
  const rooms=[{key,name:'Room 1'}];
  assert.deepEqual(readRooms(JSON.stringify({rooms,current:'missing'}),key),{rooms,current:key});
  assert.throws(()=>readRooms(JSON.stringify({rooms:[{key:'unrelated',name:'bad key'}]}),key));
});
