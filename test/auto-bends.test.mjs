import test from 'node:test';
import assert from 'node:assert/strict';
import {routeChain,routePoint,routeLength,rebuildRoutes,wallsFor,routeKinds,sizeText,routeTapeLength,startFaceOffsets,startFromEdge} from '../model.js';
import {roomFile,openRoomFile} from '../handoff.js';
import {rectangleWalls} from '../curves.js';

const steps=rectangleWalls(6000,5000),walls=wallsFor(steps);
const first={type:'feature',kind:'Duct',wall:0,uid:'root',heightReading:{from:'floor',mm:2700},
  route:{start:{x:0,y:1350},angle:0,length:260,width:240,turn:0}};
const parts=[{uid:'a',turn:1,corner:true},{uid:'b',turn:0,value:2245},{uid:'c',turn:-1,corner:true},{uid:'d',turn:0,value:2665}];
const end=f=>routePoint(f.route,routeLength(f.route));
const near=(p,x,y)=>assert.ok(Math.hypot(p.x-x,p.y-y)<1e-6,JSON.stringify(p));
const edgeRoot={...first,route:{...first.route,length:140,edgeTape:true}};
const edgeParts=[parts[0],{...parts[1],value:2005},parts[2],{...parts[3],value:2545}];
test('visible edge gaps reproduce AIPL centre geometry and survive editable room export',()=>{
  for(const kind of routeKinds){
    const items=routeChain({...edgeRoot,kind},edgeParts,walls);
    const saved=openRoomFile(roomFile('Tape gaps',[...steps,...items])).actions.slice(-5);
    const legacy=routeChain({...first,kind},parts,walls);
    assert.deepEqual(saved.map(o=>o.outline),legacy.map(o=>o.outline));
    assert.deepEqual([0,2,4].map(i=>routeTapeLength(saved[i].route)),[140,2005,2545]);
    assert.match(sizeText(saved[2]),/2005 mm gap between facing edges/);
    near(end(saved[4]),2925,3595);
  }
});
test('straight joins have no allowance, and a wall stop includes just one adjoining edge',()=>{
  const list=routeChain(edgeRoot,[{uid:'s',turn:0,value:140},parts[0],{...parts[1],toWall:true,value:NaN}],walls);
  assert.equal(list[0].route.length,140);
  assert.equal(list[1].route.cornerLength,260);
  assert.equal(routeTapeLength(list[3].route),3530);
  near(end(list[3]),400,5000);
  assert.throws(()=>routeChain(edgeRoot,[parts[0],{...parts[1],value:-10}],walls),/positive/);
});
test('wall-relative edge readings use the transverse axis, including negative zero and tilted starts',()=>{
  assert.deepEqual(startFaceOffsets(-270,240),[120,0]);
  assert.deepEqual(startFaceOffsets(180,240),[0,120]);
  assert.equal(startFromEdge(140,120),260);
  assert.equal(startFromEdge(-140,120),-260);
  assert.equal(startFromEdge(-0,120),-120);
  assert.equal(startFromEdge(0,120),120);
  for(const pad of startFaceOffsets(45,240))assert.ok(Math.abs(pad-120/Math.sqrt(2))<1e-8);
});
test('AIPL turns keep measured intersections, end and height through file reload',()=>{
  for(const kind of routeKinds){
    const list=routeChain({...first,kind},parts,walls);
    const file=roomFile('Two bends',[...steps,...list]);
    const items=openRoomFile(file).actions.slice(-5);
    near(end(items[4]),2925,3595);
    assert.equal(items[2].route.cornerLength,2245);
    assert.match(sizeText(items[1]),/estimated/);
    for(const [i,item] of items.entries()){
      if(i)near(item.route.start,end(items[i-1]).x,end(items[i-1]).y);
      assert.equal(item.heightReading.mm,2700);
    }
  }
});
test('editing a bend preserves both adjoining centre lines and the final end',()=>{
  const list=routeChain(first,parts,walls);
  Object.assign(list[1].route,{autoBend:false,radius:50});
  Object.assign(list[3].route,{autoBend:false,radius:85});
  const exact=rebuildRoutes(list,walls);
  assert.deepEqual([0,2,4].map(i=>exact[i].route.length),[90,1870,2460]);
  near(end(exact[4]),2925,3595);
  exact[2].route.cornerLength=2000;
  near(end(rebuildRoutes(exact,walls)[4]),2925,3350);
  assert.equal(first.route.length,260);
});
test('short runs tighten neighbouring curves, impossible widths stop before save',()=>{
  const short=parts.map(p=>p.uid==='b'?{...p,value:300}:p);
  const list=routeChain(first,short,walls);
  near(end(list[4]),2925,1650);
  assert.ok(list[2].route.length>0&&list[1].route.radius>0);
  short[1].value=200;
  assert.throws(()=>routeChain(first,short,walls),/Too short/);
});
test('to wall reports the full tape distance and updates on resize',()=>{
  const list=routeChain(first,[parts[0],{...parts[1],value:NaN,toWall:true}],walls);
  near(end(list[2]),260,5000);
  assert.equal(list[2].route.cornerLength,3650);
  const resized=rebuildRoutes(list,wallsFor(rectangleWalls(6000,5400)));
  near(end(resized[2]),260,5400);
  assert.equal(resized[2].route.cornerLength,4050);
});
