import test from 'node:test';
import assert from 'node:assert/strict';
import {ductFrame,outletBox,addFeature,outletIssue,geometry,exportDxf,wallsFor,drawnRoute} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile,surveyGuide,reviewRoom} from '../handoff.js';
import {commonDuctPlane,faceGuides} from '../guides.js';

const room=rectangleWalls(6200,4200),walls=wallsFor(room);
const side={face:'a',length:900,depth:350,offset:650,fromEnd:false,drop:0,checked:true,across:null};
const bottom={face:'bottom',length:1000,depth:500,offset:700,fromEnd:true,drop:100,checked:true,across:null};
const duct={type:'feature',kind:'Duct',wall:0,run:400,span:5400,width:750,gap:1300,side:1,
  section:'rect',drop:400,positionSource:'measured offsets',outlets:[side,bottom]};
const frame=ductFrame(walls,duct);
test('side projection, flush position and end-anchored spacing follow the parent duct',()=>{
  const b=outletBox(frame,bottom);
  assert.deepEqual(outletBox(frame,side).points[0],{x:1050,y:950});
  assert.deepEqual([b.x,b.y,b.endGap],[3700,125,700]);
  assert.deepEqual(faceGuides(walls,b).map(g=>g.mm),[4100,1100,1425,2275]);
  const rotated=ductFrame(walls,{...duct,span:3000,rotation:90,run:2500,gap:150});
  assert.deepEqual([rotated.start,rotated.end,rotated.a],['Top','Bottom','Right']);
  const box=outletBox(rotated,bottom);
  assert.equal(box.x,1300);assert.equal(box.endGap,700);
  assert.ok(Math.abs(box.points[0].y-1450)<1e-6);
  assert.equal(outletBox(frame,{...bottom,across:0}).y,0);
  assert.equal(outletBox(frame,{...side,face:'b'}).y,750);
});
test('invalid projection, overlap and duct changes are rejected, touching edges are valid',()=>{
  const check=outlets=>addFeature(walls,[],{...duct,outlets});
  for(const offset of [-1,NaN,5000])assert.throws(()=>check([{...side,offset}]));
  assert.throws(()=>check([side,{...side,offset:900}]),/overlap/);
  assert.doesNotThrow(()=>check([side,{...side,offset:1550}]));
  assert.doesNotThrow(()=>check([side,{...side,face:'b'}]));
  assert.throws(()=>check([{...bottom,across:251}]),/underside/);
  assert.throws(()=>addFeature(walls,[],{...duct,span:1500}),/past/);
  assert.match(outletIssue(walls,[],3200,{...duct,gap:100},side),/Outside/);
  assert.match(outletIssue(walls,[],3200,duct,{...bottom,drop:3000}),/floor/);
  assert.match(commonDuctPlane([duct],3200),/pending/);
});
test('editable room roundtrip, DXF and survey corrections keep both attached outlets',()=>{
  const draft={...duct,outlets:[side,{...bottom,checked:false}]};
  const file=roomFile('test',[...room,draft]);
  assert.equal(JSON.parse(file).version,8);
  assert.deepEqual(openRoomFile(file).actions.at(-1),draft);
  const scene=geometry(room,[draft],3200);
  assert.equal(scene.paths.filter(p=>p.layer==='Grille'&&p.closed).length,2);
  const dxf=exportDxf(scene);
  assert.match(dxf,/Field_Grille/);
  assert.match(dxf,/Outlet 2 Underneath/);
  const checks=reviewRoom(walls,[draft],{slab:3200});
  assert.equal(checks.find(c=>c.target==='outlet').outletIndex,1);
  assert.match(JSON.stringify(surveyGuide(walls,[draft],checks)),/Outlet 2/);
});
test('routed ducts use the actual straight lengths between bends',()=>{
  const base={type:'feature',kind:'Duct',wall:0,route:{width:350,start:{x:0,y:600}},drop:400};
  const route=drawnRoute(base,[{angle:0,value:2900,uid:'first'},{angle:90,value:2200,uid:'next'}],walls);
  assert.equal(ductFrame(walls,route[1]),null);
  assert.ok(ductFrame(walls,route[0]).L<2900);
  assert.doesNotThrow(()=>addFeature(walls,[],{...route[0],outlets:[side]}));
  assert.throws(()=>addFeature(walls,[],{...route[1],outlets:[side]}),/straight/);
});
