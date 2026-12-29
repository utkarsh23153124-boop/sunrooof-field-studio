import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleParts,columnParts,trimCuts} from '../room-joints.js';

const rect=(x,y,X,Y)=>[{x,y},{x:X,y},{x:X,y:Y},{x,y:Y}];
const block=(x,y,X,Y,lo,hi)=>({x,y,X,Y,points:rect(x,y,X,Y),lo,hi});
const column=block(0,0,300,300,0,5000);
const beam=block(0,0,5000,300,4400,5000);
const area=points=>Math.abs(points.reduce((a,p,i)=>{
  const q=points[(i+1)%points.length];
  return a+p.x*q.y-p.y*q.x;
},0))/2;
const volume=pieces=>pieces.reduce((a,b)=>a+area(b.points)*(b.hi-b.lo),0);

test('A beam owns the entire shared face, the measured column stays intact',()=>{
  const parts=columnParts(column,[beam]);
  assert.deepEqual(parts,[{points:column.points,lo:0,hi:4400}]);
  assert.equal(column.hi,5000);
  assert.equal(columnParts(column,[block(300,0,5000,300,4000,5000)]),null);
});
test('Two partial beams at different levels trim only the common volume',()=>{
  const a=block(0,0,5000,150,4400,5000),b=block(150,0,300,5000,4200,5000);
  for(const beams of [[a,b],[b,a]])assert.equal(volume(columnParts(column,beams)),
    300*300*4200+150*300*200+150*150*600);
});
test('Diagonal and concave cuts support either winding',()=>{
  const square=rect(0,0,300,300);
  const triangle=[{x:0,y:0},{x:300,y:0},{x:0,y:300}];
  const l=[{x:0,y:0},{x:300,y:0},{x:300,y:150},{x:150,y:150},{x:150,y:300},{x:0,y:300}];
  for(const cut of [triangle,l])for(const polygon of [cut,[...cut].reverse()]){
    assert.equal(visibleParts(square,[polygon]).reduce((s,p)=>s+area(p),0),90000-area(cut));
  }
});
test('Skirting stops at columns on both walls of a corner in either direction',()=>{
  for(const [a,b,wind] of [[{x:0,y:0},{x:5000,y:0},1],[{x:0,y:0},{x:0,y:5000},-1]]){
    for(const cuts of [trimCuts([column],a,b,wind),trimCuts([column],b,a,-wind)]){
      for(const d of [15,16.5]){
        const parts=visibleParts(rect(0,0,5000,d),cuts);
        assert.equal(parts.reduce((s,p)=>s+area(p),0),4700*d);
      }
    }
  }
});

import {roomMesh} from '../room-preview.js';
import {geometry} from '../model.js';
import {rectangleWalls} from '../curves.js';

test('Basic preview also cuts off the column at the beam underside',()=>{
  const base={type:'feature',wall:0,run:0,width:300,gap:0,side:1};
  const objects=[{...base,kind:'Column',span:300,height:5000},{...base,kind:'Beam',span:6200,drop:600}];
  const scene=geometry(rectangleWalls(6200,5000),objects,5000);
  const mesh=roomMesh(scene,objects,5000,columnParts);
  const points=mesh.faces.filter(f=>['#707b77','#424944'].includes(f.color)).flatMap(f=>f.pts);
  assert.equal(Math.max(...points.map(p=>p[2])),4400);
});
