import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,along,drawnRoute,snapServiceEnd,routePoint,routeLength,
  routeTapeLength,measuredPath,rebuildRoutes,obstacleClearances} from '../model.js';
import {rectangleWalls} from '../curves.js';

const sunroom=height=>wallsFor([90,0,270].map((angle,i)=>({angle,rise:0,length:[5000,6000,height][i]})).concat({derived:true}));
const base={type:'feature',kind:'ACPipe',wall:0,route:{width:300,start:{x:1750,y:0}}};
const legs=[850,800,500].map((value,i)=>({value,angle:i===1?270:0,uid:'part'+i}));
const up={angle:270,uid:'up',value:1};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('Sunroom W4 stops a 300 mm pipe at the near edge and follows a changed slope',()=>{
  const walls=sunroom(6000),trial=legs.concat(up);
  const attached=snapServiceEnd(base,trial,walls,[],{x:1800,y:-300},10);
  assert.equal(attached?.toWall,true);
  assert.equal(snapServiceEnd(base,trial,walls,[],{x:1800,y:200},10),null);
  const saved=drawnRoute(base,legs.concat(attached),walls);
  assert.equal(measuredPath(saved,saved[0],walls),null);
  for(const height of [6000,5000,4400]){
    const room=sunroom(height),chain=rebuildRoutes(structuredClone(saved),room);
    const tip=chain.at(-1),r=tip.route,p=routePoint(r,routeLength(r)),end=along(room[0],p.x,p.y);
    const slope=(5000-height)/6000;
    near(end.x,1800);
    near(end.y,1800*slope+150*Math.abs(slope));
    near(routeTapeLength(r),500-end.y);
    const {fit,gaps}=obstacleClearances(room,[],tip);
    near(fit.outside,0);
    const gap=gaps.find(g=>g.side==='Top');
    assert.equal(gap.wall,3);
    assert.equal(gap.mm,0);
    near(gap.start.x,1800+150*Math.sign(slope));
    near(gap.start.y,gap.end.y);
    const shorter=drawnRoute(base,legs.concat({...up,value:routeTapeLength(r)-100}),room).at(-1);
    near(obstacleClearances(room,[],shorter).gaps.find(g=>g.side==='Top').mm,100);
    chain.filter(o=>!o.route.turn).slice(0,-1).forEach((o,i)=>near(routeTapeLength(o.route),legs[i].value));
  }
});

test('continue from any piece, preserving original readings, bend identities and connections through 16 turns',()=>{
  const room=wallsFor(rectangleWalls(16000,16000));
  const origin={...base,route:{width:300,start:{x:0,y:900}}};
  const runs=Array.from({length:17},(_,i)=>({uid:'part'+i,angle:i%2?90:0,value:500+i}));
  const saved=drawnRoute(origin,runs.slice(0,5),room);
  const original=structuredClone(saved);
  for(const selected of saved){
    const path=measuredPath(saved,selected,room);
    assert.equal(path.end.uid,'part4');
    const result=drawnRoute(origin,path.legs.concat(runs.slice(5)),room);
    assert.deepEqual(result.slice(0,saved.length).map(o=>o.uid),saved.map(o=>o.uid));
    assert.equal(result.length,33);
    result.forEach((o,i)=>{
      if(i)assert.equal(o.route.parent,result[i-1].uid);
      if(!o.route.turn)near(routeTapeLength(o.route),runs[i/2].value);
    });
  }
  assert.deepEqual(saved,original);
  assert.equal(measuredPath([...saved,{...saved[1],uid:'branch'}],saved[0],room),null);
});

test('a notch across one pipe edge cannot become a wall stop',()=>{
  const points=[[0,0],[5000,0],[5000,4000],[2360,4000],[2360,1750],[2350,1750],[2350,4000],[0,4000]];
  const room=wallsFor(points.map(([x,y],i)=>{
    const [a,b]=points[(i+1)%points.length];
    return {rise:0,length:Math.hypot(a-x,b-y),angle:Math.atan2(b-y,a-x)*180/Math.PI};
  }));
  const origin={...base,route:{width:300,start:{x:1000,y:1700}}};
  assert.equal(snapServiceEnd(origin,[legs[0]],room,[],{x:5000,y:1700},30),null);
});
