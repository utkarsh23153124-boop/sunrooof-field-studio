import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry,wallsFor,exportDxf} from '../model.js';
import {surveyDrawings,surveyDrawing} from '../handoff.js';
import {pointTypes,circular,bindPoint,wallFace} from '../kitchen.js';
import {cadName} from '../field-flow.js';

const steps=rectangleWalls(4000,3500),walls=wallsFor(steps);
const room={purpose:'kitchen',slab:3000};
function make(wall,id,type,readings={}){
  const size=circular(type)?{diameter:75}:{width:220,height:90};
  return bindPoint({id,type,label:pointTypes[type][0],gap:465,offset:1100,
    side:'left',vertical:'floor',...size,...readings},wallFace(walls,wall,[],room));
}
const points=[make(0,1,'switch'),make(1,2,'socket16',{side:'right',vertical:'top',gap:400,offset:1700,width:100,height:100}),
  make(2,3,'water',{side:'right',gap:200,offset:600,diameter:100}),make(2,4,'drain',{vertical:'top',gap:1050,offset:2400})];
const details={...room,ept:points};
const draw=(id,d=details,objects=[])=>surveyDrawing(geometry(steps,objects,d.slab),objects,d,id);
const countDims=cad=>cad.split('\nDIMENSION\n').length-1;

test('download list has one plan plus one elevation per distinct wall, always in wall order',()=>{
  const choices=surveyDrawings(walls,[],{...details,ept:[...points].reverse()});
  assert.deepEqual(choices.map(v=>v.id),['plan','ept-0','ept-1','ept-2']);
  assert.deepEqual(choices.map(v=>cadName('My/Kitchen',false,v.name)),[
    'My_Kitchen - Main plan.dxf','My_Kitchen - W1 - EPT.dxf','My_Kitchen - W2 - EPT.dxf','My_Kitchen - W3 - EPT.dxf']);
  assert.equal(cadName('Room',true,choices[1].name),'Room - DRAFT - W1 - EPT.dxf');
  const combined=exportDxf(draw());
  assert.equal(countDims(combined),24);
  for(const code of ['SW-1','S16-2','WI-3','DR-4'])assert.ok(combined.includes(code));
  assert.equal(combined.split(' / EPT / INSIDE').length-1,3);
  assert.equal(combined.split('\nCIRCLE\n').length-1,2);
  const plan=draw('plan');
  assert.equal(plan.paths.some(p=>p.layer==='Elevation'),false);
  assert.equal(plan.notes.filter(n=>n.eptTag).length,4);
  assert.equal(countDims(exportDxf(plan)),4);
});

test('standalone elevations use the inside left corner at floor level, all sizes and true circles',()=>{
  const a=draw('ept-0'),b=draw('ept-1'),c=draw('ept-2');
  assert.deepEqual(a.paths[0].points[3],{x:0,y:0});
  assert.deepEqual(a.paths[1].points[3],{x:465,y:-1100});
  assert.deepEqual(b.paths[1].points[3],{x:3000,y:-1200});
  assert.deepEqual(c.paths.filter(p=>p.center).map(p=>[p.center.x,-p.center.y,p.radius]),[[3750,650,50],[1087.5,562.5,37.5]]);
  for(const [i,scene] of [a,b,c].entries()){
    const cad=exportDxf(scene);
    assert.equal(scene.walls.length,0);
    assert.ok(cad.includes('W'+(i+1)+' EPT ELEVATION'));
    assert.equal(countDims(cad),i===2?8:6);
    for(const p of points)assert.equal(cad.includes(p.label),p.wall===i);
    assert.doesNotMatch(cad,/NaN|Infinity/);
  }
});

test('all point types keep nearest-edge dimensions across both axes including paired zero readings',()=>{
  for(const type of Object.keys(pointTypes))for(const side of ['left','right'])for(const vertical of ['top','floor']){
    const p=make(0,1,type,{side,vertical,gap:0,offset:0});
    const scene=draw('ept-0',{...room,ept:[p]});
    const dims=scene.eptDimensions.map(({a,b})=>Math.hypot(b.x-a.x,b.y-a.y));
    assert.deepEqual(dims,circular(type)?[4000,3000,75]:[4000,3000,220,90]);
    const cad=exportDxf(scene);
    assert.ok(cad.includes(side+' 0 mm / '+vertical+' 0 mm'),type);
    assert.equal(countDims(cad),dims.length,type);
  }
});

test('crowded outlet row retains all native readings and stacked points have separate plan leaders',()=>{
  const row=Array.from({length:25},(_,i)=>make(0,i+1,'socket6',{gap:200+150*i,width:90}));
  const cad=exportDxf(draw('ept-0',{...room,ept:row}));
  assert.equal(countDims(cad),102);
  const stack=draw('plan',{...room,ept:[make(0,1,'switch'),make(0,2,'switch',{offset:1900})]});
  const plotted={lines:[],labels:[],arcs:[],symbols:[]};
  exportDxf(stack,plotted);
  const labels=plotted.labels.filter(l=>/^SW-/.test(l.value));
  assert.equal(labels.length,2);
  assert.notDeepEqual(labels[0].p,labels[1].p);
});

test('removing the last point removes that elevation, stale downloads never export another wall',()=>{
  const remaining={...room,ept:points.slice(0,2)};
  assert.deepEqual(surveyDrawings(walls,[],remaining).map(v=>v.id),['plan','ept-0','ept-1']);
  for(const id of ['ept-2','ept-99','front-1','bad'])assert.throws(()=>draw(id,remaining),/changed/);
  const stale=draw('ept-1',{...details,slab:3400});
  assert.ok(exportDxf(stale).includes('CHECK / S16-2'));
  assert.equal(stale.paths.length,1);
});

test('manual views, named doors and plain SUNROOOF surveys keep independent CAD content',()=>{
  const door={kind:'Door',type:'feature',wall:3,span:900,run:1000,height:2100,destination:'Balcony'};
  const d={...details,elevations:[{wall:0,length:4000,height:3000,datum:'raw',items:[
    {shape:'box',label:'Hood',left:300,bottom:1800,width:800,height:500}]}]};
  assert.deepEqual(surveyDrawings(walls,[door],d).map(v=>v.id),['plan','ept-0','ept-1','ept-2','ept-3','front-0']);
  assert.match(exportDxf(draw('ept-3',d,[door])),/Balcony.+lintel 2100 mm/);
  const manual=exportDxf(draw('front-0',d,[door]));
  assert.match(manual,/Hood/);
  assert.doesNotMatch(manual,/SW-1|Balcony/);
  assert.doesNotMatch(exportDxf(draw('ept-0',d)),/Hood/);
  const sunroof={slab:3000,purpose:'sunroof'};
  assert.equal(surveyDrawings(walls,[],sunroof).length,1);
  assert.equal(exportDxf(draw('all',sunroof)),exportDxf(geometry(steps,[],3000)));
});
