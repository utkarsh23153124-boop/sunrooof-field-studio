import test from 'node:test';
import assert from 'node:assert/strict';
import {placementAreas,extendPlacement,updateMarkedFrames,refitMarkedArea} from '../placement.js';
import {frameAtTap} from '../product-view.js';

const area={x:200,y:300,w:1400,h:1600};
const frame={...area,x:250,w:1200,code:'GR2B',family:'GR',finish:'oak',rotated:true};
const other={...area,x:2500};
const unit={...frame,x:2600};

test('A resize checks the new frame against the whole room and keeps its neighbours and finish',()=>{
  const original=[frame,unit],small={...unit,w:840,code:'GR1B',finish:'white'};
  const options=[{designCode:'CL',units:[small]},{designCode:'GR',units:[unit]},{designCode:'GR',units:[small]}];
  const check=list=>({issues:list[1].w>900?['not enough space']:[]});
  const result=refitMarkedArea(original,other,options,check);
  assert.equal(result[0],frame);
  assert.deepEqual(result[1],{...small,finish:'oak'});
  assert.equal(refitMarkedArea(original,other,options.slice(0,2),check),undefined);
  assert.equal(refitMarkedArea(original,other,options,()=>({issues:['clearance']})),undefined);
  assert.deepEqual(original,[frame,unit]);
});

test('Taps cycle through overlapping frames and skip unrelated frames',()=>{
  const list=[frame,unit,{...frame,x:500},{...frame,x:600}];
  const point={x:800,y:800};
  assert.equal(frameAtTap(list,point,3),2);
  assert.equal(frameAtTap(list,point,2),0);
  assert.equal(frameAtTap(list,point,0),3);
  assert.equal(frameAtTap(list,{x:255,y:800},3),0);
  assert.equal(frameAtTap(list,{x:0,y:0},3),-1);
});

test('Manual placements get exact bounds without turning gaps into unusable space',()=>{
  assert.deepEqual(placementAreas([], [frame,unit]),[{x:250,y:300,w:1200,h:1600},{x:2600,y:300,w:1200,h:1600}]);
  assert.deepEqual(placementAreas([area],[frame]),[area]);
});

test('Adding an area preserves the first frame and rejects conflicting or mismatched suggestions',()=>{
  const suggestions=[
    {designCode:'CL',units:[unit]},
    {designCode:'GR',units:[{...unit,x:1460}]},
    {designCode:'GR',units:[{...unit,finish:undefined}]}
  ];
  const check=units=>({issues:units[1].x<1600?['gap']:[]});
  const existing=Object.freeze([Object.freeze(frame)]);
  assert.deepEqual(extendPlacement(existing,suggestions,check),[frame,unit]);
  assert.equal(extendPlacement(existing,suggestions.slice(0,2),check),undefined);
  assert.equal(extendPlacement(existing,suggestions,()=>({issues:['too low']})),undefined);
});

test('Moving, resizing and removing one area leaves its neighbour unchanged',()=>{
  const before=[area,other],units=[frame,unit];
  assert.deepEqual(updateMarkedFrames(before,[area,{...other,x:2200}],units),[frame,{...unit,x:2300}]);
  assert.deepEqual(updateMarkedFrames(before,[{...area,w:1200},other],units),[{...frame,x:200},unit]);
  assert.deepEqual(updateMarkedFrames(before,[other],units),[unit]);
});
