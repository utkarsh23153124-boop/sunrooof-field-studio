import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,snapRunEnds,remainingRun,snapPlacement,runKinds,routeKinds,snapDrawnEnd,
  footprint,obstacleClearances,savedBeamAxis,outlineKinds,gapTypes,catalogue} from '../model.js';
import {rectangleWalls} from '../curves.js';

const room=wallsFor(rectangleWalls(5000,5000));
const p=(x,y)=>({x,y});
const boundary=points=>wallsFor(points.map(([x,y],i)=>{
  const [a,b]=points[(i+1)%points.length];
  return {rise:0,length:Math.hypot(a-x,b-y),angle:Math.atan2(b-y,a-x)*180/Math.PI};
}));

test('a swipe and two taps resolve the same full-width stops in either direction',()=>{
  const snap=(a,b,t=100)=>snapRunEnds(room,a,b,300,t);
  assert.deepEqual(snap(p(-20,900),p(5039,925)),{a:p(0,900),b:p(5000,900),attached:[3,1]});
  assert.deepEqual(snap(p(4902,1100),p(15,1112)),{a:p(5000,1100),b:p(0,1100),attached:[1,3]});
  assert.deepEqual(snap(p(1200,4999),p(1210,-12)),{a:p(1200,5000),b:p(1200,0),attached:[2,0]});
  assert.deepEqual(snap(p(1400,1200),p(5012,1218)),{a:p(1400,1200),b:p(5000,1200),attached:[1]});
  assert.deepEqual(snap(p(1400,1200),p(5012,1218),0).attached,[]);
  assert.deepEqual(snap(p(1400,1200),p(5012,1800)).attached,[]);
  assert.deepEqual(snapRunEnds(room,p(8,1800),p(5005,1900),0,50),
    {a:p(0,1800),b:p(5000,1900),attached:[3,1]});
});

test('all linear tools support gap editing for a saved wall span, all bent services resolve wall ends',()=>{
  for(const kind of runKinds){
    assert.ok(outlineKinds.includes(kind),kind);
    assert.equal(savedBeamAxis(room,{kind,wall:0,freeRun:true,
      outline:[p(0,950),p(5000,950),p(5000,650),p(0,650)]}),'x',kind);
  }
  for(const kind of routeKinds){
    const base={type:'feature',kind,wall:0,route:{width:300,start:p(0,1562)}};
    const legs=[{uid:'first',angle:0,value:2000},{uid:'middle',angle:270,value:500},{uid:'last',angle:0,value:2739}];
    assert.ok(snapDrawnEnd(base,legs,room,p(5039,2000),90)?.toWall,kind);
  }
});

test('only the connected end needs a square face and the whole strip must fit',()=>{
  const sloped=boundary([[0,0],[5000,0],[5000,4000],[600,4000]]);
  const r={start:p(1900,1800),width:300,angle:0};
  assert.equal(remainingRun(sloped,sloped[0],r),3100);
  assert.throws(()=>remainingRun(sloped,sloped[0],{...r,angle:180}),/tilted/);
  const notch=boundary([[0,0],[5000,0],[5000,4000],[2360,4000],[2360,1750],[2350,1750],[2350,4000],[0,4000]]);
  assert.deepEqual(snapRunEnds(notch,p(1100,1700),p(5040,1700),300,60).attached,[]);
  assert.throws(()=>remainingRun(notch,notch[0],{...r,start:p(1100,1700)}),/step/);
});

test('fixed objects and openings keep their measured sizes when moved to a wall or corner',()=>{
  for(const kind of Object.keys(catalogue).filter(k=>k!=='WallFace')){
    const f={kind,wall:0,run:4561,span:400,...(gapTypes.has(kind)?{}:{gap:39,side:1,width:400})};
    const {feature}=snapPlacement(room,[],f,20,50);
    assert.equal(feature.run,4600,kind);
    if(!gapTypes.has(kind))assert.equal(feature.gap,0,kind);
    assert.equal(feature.span,f.span);
    assert.equal(feature.width,f.width);
  }
  const f={kind:'Beam',wall:0,run:4961,span:1800,gap:3239,side:1,width:300,rotation:90};
  const {feature}=snapPlacement(room,[],f,50);
  const {gaps,fit}=obstacleClearances(room,[],feature);
  assert.equal(fit.outside,0);
  assert.deepEqual(gaps.map(g=>Math.round(g.mm)),[4700,0,3200,0]);
  const [a,b]=footprint(room[0],feature);
  assert.equal(b.y-a.y,1800);
});
