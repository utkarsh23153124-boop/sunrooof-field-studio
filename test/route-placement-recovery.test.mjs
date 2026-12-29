import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {drawnRoute,routeTapeLength,routeTapePoints,routePoint,routeLength,wallsFor} from '../model.js';
import * as geometry from '../placement.js';
import {savedFit} from '../product-view.js';
import {translatedMarks} from '../marked-areas.js';

const steps=rectangleWalls(6200,5000),walls=wallsFor(steps);
const pipe={type:'feature',kind:'ACPipe',wall:0,route:{width:300,start:{x:0,y:814}},
  heightReading:{from:'slab',mm:450},drop:450,positionSource:'measured offsets'};
const legs=[{angle:0,value:3000,uid:'a'},{angle:90,value:3100,uid:'b'},{angle:0,toWall:true,uid:'c'}];
const chain=drawnRoute(pipe,legs,walls);
const rounded=p=>[Math.round(p.x),Math.round(p.y)];
test('tape markers include the elbow allowances once, from face to face and up to the wall',()=>{
  assert.deepEqual([0,2,4].map(i=>chain[i].route.length),[2850,2800,2750]);
  assert.deepEqual([0,2,4].map(i=>routeTapeLength(chain[i].route)),[3000,3100,2900]);
  assert.deepEqual([0,2,4].map(i=>routeTapePoints(chain,i).map(rounded)),[
    [[0,814],[3000,814]],[[3150,964],[3150,4064]],[[3300,4214],[6200,4214]]
  ]);
  assert.throws(()=>routeTapePoints(chain,1),/straight/);
  const wider=drawnRoute(pipe,legs,wallsFor(rectangleWalls(6400,5000)));
  assert.equal(routeTapeLength(wider.at(-1).route),3100);
  assert.equal(routeTapePoints(wider,4)[1].x,6400);
});
test('repeated left and right turns preserve each tape reading, height and continuous joints',()=>{
  const values=[3000,700,700,700,700,700,750];
  const route=drawnRoute(pipe,values.map((value,i)=>({value,angle:(i%2)*90,uid:'run'+i})),walls);
  assert.equal(route.length,13);
  for(const [i,{route:r,drop}] of route.entries()){
    assert.equal(drop,450);
    if(i)assert.deepEqual(rounded(r.start),rounded(routePoint(route[i-1].route,routeLength(route[i-1].route))));
    if(r.turn)continue;
    const [a,b]=routeTapePoints(route,i);
    assert.equal(Math.round(Math.hypot(a.x-b.x,a.y-b.y)),values[i/2]);
  }
});

const product={x:500,y:400,w:1693,h:3696,code:'GR4C',family:'GR',rotated:false,finish:'WH'};
const region={x:410,y:380,w:1880,h:3750};
const catalog={designs:[{code:'GR',sizes:[{code:'GR4C',cols:4,rows:3,consoles:12}],colours:[{code:'WH'}]}]};
const engine={outerOf:()=>({colsSide:1693,rowsSide:3696})};
const params={wallGap:152.4,obstacleGap:152.4,wardrobeGap:152.4,portionGap:304.8};
function recover(objects,restore=[product],regions=[region],minimum=2438.4){
  const frame={...geometry.measuredFrame(steps,objects,{slab:3180}),regions,previewSlabs:true,underDucts:true};
  const checkAreas=(boxes,units)=>geometry.checkExact({...frame,regions:boxes},units,params,3180,190,minimum);
  return {frame,checkAreas,fit:savedFit({settings:{restore},frame,catalog,engine,geometry,params,underBeams:false,checkAreas})};
}
test('a saved marked Green layout highlights the pipe and previews a validated move with its area',()=>{
  const {frame,checkAreas,fit}=recover(chain);
  assert.equal(fit.conflicts[0].sourceIndex,0);
  assert.equal(fit.conflicts[0].gap,152.4);
  const next=fit.adjust();
  assert.equal(next[0].y,1116.4);
  assert.deepEqual({...next[0],y:400},fit.units[0]);
  assert.equal(fit.units[0].y,400);
  const marks=translatedMarks(frame,fit.units,next);
  assert.equal(marks.regions[0].y,1096.4);
  assert.equal(frame.regions[0].y,380);
  assert.deepEqual(checkAreas(marks.regions,next).issues,[]);
  assert.equal(recover(chain,next,marks.regions).fit,null);
});
test('an unmarked layout keeps the unaffected frame fixed',()=>{
  const other={...product,x:4250};
  const {fit,checkAreas}=recover(chain.slice(0,1),[product,other],[]);
  const next=fit.adjust();
  assert.deepEqual(next[1],fit.units[1]);
  assert.ok(next[0].y>product.y);
  assert.deepEqual(checkAreas([],next).issues,[]);
});
test('no adjustment is offered when a cross-room pipe or minimum height prevents a fit',()=>{
  const across=drawnRoute({...pipe,route:{width:300,start:{x:0,y:2500}}},[{angle:0,uid:'block',toWall:true}],walls);
  for(const {fit} of [recover(across),recover(chain,[product],[region],3300)]){
    const before=structuredClone(fit.units);
    assert.equal(fit.adjust(),undefined);
    assert.deepEqual(fit.units,before);
  }
});
