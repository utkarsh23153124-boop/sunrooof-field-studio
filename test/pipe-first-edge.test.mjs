import test from 'node:test';
import assert from 'node:assert/strict';
import {bottomHeight,pipeKinds,requireSiteMeasurements,serviceDiameter,toFirstEdgeMm,toBottomMm,
  pipeByEdge,wallsFor,geometry,exportDxf,drawnRoute,parseLength} from '../model.js';
import {openRoomFile,roomFile} from '../handoff.js';
import {rectangleWalls} from '../curves.js';
import {inspectRoom} from '../room-inspect.js';
import {lessonFor,diagram} from '../measurement-lessons.js';
import {hindi} from '../field-language.js';
import {parseRun,resolveRun} from '../spoken-run.js';
import {viewPose} from '../plan-view.js';

const steps=rectangleWalls(4600,3500),walls=wallsFor(steps);
const site={type:'survey',site:'Kitchen',slab:3000};
const base={type:'feature',wall:0,run:0,gap:400,width:120,span:2300,side:1,positionSource:'measured offsets'};
const beam={...base,uid:'beam',kind:'Beam',drop:450};
const sunken={...base,uid:'ss',kind:'SunkenSlab',drop:200};
const refs=[beam,sunken];
test('Only descending pipe readings include the outside diameter in the stored underside distance',()=>{
  for(const kind of pipeKinds){
    for(const [from,gap,mm,floor] of [['slab',80,200,2800],['slab',0,120,2880],
      ['floor',2100,2100,2100],['beam',30,150,2400],['beam',0,120,2430],['sunken',0,120,2680]]){
      const reading={from,mm:toBottomMm(kind,from,gap,120)};
      if(from==='beam')reading.beam='beam';
      if(from==='sunken')reading.slabId='ss';
      assert.equal(reading.mm,mm);
      const f={...base,kind,heightReading:reading,drop:from==='slab'?reading.mm:null};
      requireSiteMeasurements(f,site.slab,refs);
      assert.equal(bottomHeight(f,site.slab,refs),floor);
      assert.equal(toFirstEdgeMm(kind,from,reading.mm,120),gap);
    }
  }
  for(const kind of ['Beam','Duct','AC','Grille','Column']){
    assert.equal(toBottomMm(kind,'slab',80,120),80);
    assert.equal(toFirstEdgeMm(kind,'slab',80,120),80);
  }
});

test('Mixed units, a changed diameter and impossible pipe readings',()=>{
  const gap=parseLength('3 in','mm');
  const calc=d=>toBottomMm('ACPipe','slab',gap,d);
  assert.equal(calc(120),196.2);assert.equal(calc(150),226.2);
  for(const d of [null,NaN,0,-1])assert.ok(Number.isNaN(calc(d)));
  assert.ok(Number.isNaN(toBottomMm('Pipe','slab',-1,120)));
  assert.throws(()=>requireSiteMeasurements({...base,kind:'Pipe',drop:toBottomMm('Pipe','slab',2900,120)},3000));
  assert.throws(()=>requireSiteMeasurements({...base,kind:'Pipe',heightReading:{from:'floor',mm:2900}},3000));
});

test('Legacy drops keep their location in saved files, 3D, and DXF',()=>{
  for(const extra of [{},{heightReading:{from:'slab',mm:200}}]){
    const f={...base,kind:'ACPipe',drop:200,...extra};
    const [saved]=openRoomFile(roomFile('Test',[site,...steps,f])).actions.slice(-1);
    assert.deepEqual(saved,f);
    const gap=toFirstEdgeMm(saved.kind,'slab',saved.drop,serviceDiameter(saved));
    assert.equal(gap,80);
    const scene=geometry(steps,[saved],3000);
    const item=inspectRoom(scene,[saved],3000).items.find(i=>i.kind==='ACPipe');
    assert.deepEqual([item.lo,item.hi],[2800,2920]);
    assert.match(exportDxf(scene),/DROP 200/);
  }
});

test('Diagonal and bent pipes use outside diameter, not the bounding box or the bend width',()=>{
  const diagonal={kind:'Pipe',...pipeByEdge(walls,walls[0],{x:0,y:800},{x:4600,y:2200},120,1,[walls[3],walls[1]])};
  assert.ok(Math.abs(toFirstEdgeMm('Pipe','slab',200,serviceDiameter(diagonal))-80)<1e-6);
  const root={type:'feature',kind:'ACPipe',wall:0,route:{start:{x:0,y:500},width:120},
    heightReading:{from:'slab',mm:toBottomMm('ACPipe','slab',80,120)},drop:200};
  const parts=drawnRoute(root,[{uid:'one',angle:0,value:1300},{uid:'two',angle:90,value:900}],walls);
  assert.equal(parts.length,3);
  for(const part of parts){
    assert.equal(bottomHeight(part,3000,parts),2800);
    assert.equal(toFirstEdgeMm(part.kind,'slab',part.heightReading.mm,serviceDiameter(part)),80);
  }
});

test('Spoken pipe drop is the first-edge gap, including a pipe touching the slab',()=>{
  for(const gap of [0,80]){
    const cmd=parseRun('AC pipe W2 gap 500 mm diameter 120 mm drop '+gap+' mm');
    const run=resolveRun(cmd,walls,viewPose(),3000);
    assert.equal(run.drop,gap+120);
  }
});

test('Tape arrows and translated labels match the first outside edge on every surface',()=>{
  for(const [ref,topic,start,end] of [['slab','pipeDrop',13,35],['beam','underBeam',32,48],
    ['sunken:ss','pipeSunken',13,35],['floor','pipeFloor',83,59]]){
    assert.equal(lessonFor({object:'AC pipe',ref}),topic);
    assert.ok(diagram(topic==='pipeSunken'?'pipeDrop':topic).includes('M127 '+start+'L127 '+end));
  }
  assert.equal(hindi('Slab to top of AC pipe'),'पक्की छत से एसी पाइप के ऊपरी किनारे तक');
  assert.match(hindi('Bottom of beam to top of fire pipe'),/ऊपरी किनारे/);
  assert.match(hindi('Slab to bottom · 200 mm · Floor to bottom · 2800 mm'),/निचला किनारा/);
});
