import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor,obstacleClearances,faceLookup} from '../model.js';

const walls=wallsFor(rectangleWalls(5000,4000));
function box(run,gap,kind='Column'){
  return {type:'feature',kind,wall:0,side:1,run,gap,span:300,width:300};
}

test('recomputing visible edges after a move or filter uses the current room',()=>{
  const source=box(600,400),near=box(1600,400),far=box(3200,400);
  const objects=[source,near,far];
  const gap=obstacleClearances(walls,objects,source).gaps.find(g=>g.side==='Right');
  assert.equal(faceLookup(walls,objects)(gap,source).mm,700);
  near.run=1900;
  assert.equal(faceLookup(walls,objects)(gap,source).mm,1000);
  assert.equal(faceLookup(walls,[source,far])(gap,source).mm,2300);
  assert.equal(faceLookup(walls,[source])(gap,source),null);
});

test('a connected pipe and non-flat objects are never treated as a fixed edge',()=>{
  const source={...box(600,400,'Pipe'),uid:'p',route:{}};
  const next={...box(1200,400,'Pipe'),uid:'q',route:{parent:'p'}};
  const last={...box(1550,400,'Pipe'),uid:'r',route:{parent:'q'}};
  const objects=[source,next,last,{...box(2000,400),shape:'round'},box(2600,400)];
  const gap=obstacleClearances(walls,objects,source).gaps.find(g=>g.side==='Right');
  const match=faceLookup(walls,objects)(gap,source);
  assert.equal(match.object,objects.at(-1));
  assert.equal(match.mm,1700);
});
