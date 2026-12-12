import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls,riseFromRadius,radiusFromRise} from '../curves.js';
import {origin,distance,wallsFor,checkStraightBoundary,checkDistance,geometry,exportDxf,outlineBounds,addFeature,rectangularInput} from '../model.js';
import {reviewRoom,roomFile,openRoomFile} from '../handoff.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} and ${b}`);
const line=(length,angle,rise=0)=>({type:'wall',length,angle,rise});
test('individual inside corner radii preserve tangent runs and close the room',()=>{
  const steps=rectangleWalls(4000,3000,[0,300,200,0]), ws=wallsFor(steps);
  checkStraightBoundary(ws);near(distance(ws.at(-1).end,origin),0);
  near(ws[0].length,3700);near(ws[2].length,2500);
  near(ws[1].end.x,4000);near(ws[1].end.y,300);
  near(radiusFromRise(ws[1].length,ws[1].rise),300);
  assert.equal(rectangularInput(steps,[]),null);
  assert.match(exportDxf(geometry(steps,[])),/R 300 measured/);
  assert.throws(()=>rectangleWalls(400,900,[210,200,0,0]),/exceed/);
  checkStraightBoundary(wallsFor(rectangleWalls(600,600,[300,300,300,300])));
});
test('known-radius and tape midpoint methods agree, including shallow arcs and semicircles',()=>{
  for(const [c,r] of [[600,300],[1400,2300],[30,1e8]])near(radiusFromRise(c,riseFromRadius(c,r)),r);
  assert.throws(()=>riseFromRadius(601,300));
});
test('line against actual arc and coincident arc overlaps are detected',()=>{
  assert.throws(()=>checkStraightBoundary(wallsFor([line(100,0,50),line(80,90),line(50,180),line(60,270)])),/cross or overlap/);
  assert.throws(()=>checkStraightBoundary(wallsFor([line(100,0,50),line(100,180,-50)])),/overlap/);
  checkStraightBoundary(wallsFor([line(100,0,50),line(100,180,50)]));
});
test('independent tape reading preserves mismatches and survives transfer',()=>{
  const walls=rectangleWalls(4000,3000),ws=wallsFor(walls);
  const check={from:0,to:2,mm:5012},details={type:'survey',site:'Survey',slab:3754,checks:[check]};
  assert.equal(checkDistance(ws,check).difference,12);
  assert.match(reviewRoom(ws,[],details)[0].text,/5012 mm.*5000 mm.*12 mm/);
  assert.deepEqual(openRoomFile(roomFile('Room',[...walls,details])).actions.at(-1),details);
});
test('Dresser independent underside reading remains distinct from slab minus drop',()=>{
  const f={kind:'Beam',wall:0,drop:310,depth:200,underside:3467,positionSource:'measured offsets'};
  assert.match(reviewRoom(wallsFor(rectangleWalls(2960,4140)),[f],{slab:3754})[0].text,/3444 mm.*3467 mm.*23 mm/);
  assert.deepEqual(reviewRoom(wallsFor(rectangleWalls(2960,4140)),[{...f,localSlab:3777}],{slab:3754}),[]);
});
test('turning duct outline retains all six measured corners across save, edit model and CAD',()=>{
  const outline=[[400,100],[1700,100],[1700,900],[1500,900],[1500,300],[400,300]].map(([x,y])=>({x,y}));
  const walls=rectangleWalls(3000,4000),f={type:'feature',kind:'Duct',outline,...outlineBounds(outline),wall:0,side:1,gap:0,drop:585,positionSource:'measured offsets'};
  addFeature(wallsFor(walls),[],f);
  const transfer=roomFile('Duct',[...walls,f]);assert.equal(JSON.parse(transfer).version,2);
  const loaded=openRoomFile(transfer);
  const scene=geometry(walls,[loaded.actions.at(-1)]);assert.deepEqual(scene.paths.at(-1).points,outline);
  assert.match(exportDxf(scene),/Field_Duct/);
  assert.throws(()=>outlineBounds([outline[0],outline[2],outline[1],outline[3]]));
});
test('calculated circular face clearance uses the actual arc rather than its chord',async()=>{
  const {arcFootprintGap}=await import('../curves.js');
  const [arc]=wallsFor([line(600,0,300)]);
  const box=(y)=>({points:[{x:290,y},{x:310,y},{x:310,y:y+40},{x:290,y:y+40}]});
  near(arcFootprintGap(arc,box(320)),20);
  near(arcFootprintGap(arc,box(280)),0);
  near(arcFootprintGap(arc,{center:{x:300,y:400},radius:25}),75);
  near(arcFootprintGap(arc,{center:{x:300,y:-400},radius:25}),475);
});
test('unequal measured clear gaps generate independent parallel girders in a single batch',async()=>{
  const {repeatFeature}=await import('../model.js');
  const walls=wallsFor(rectangleWalls(10000,6000));
  const g={type:'feature',kind:'Girder',wall:0,run:0,span:10000,width:80,gap:100,side:1,drop:150,fitWall:true,clearanceMeasured:true,positionSource:'wall extent'};
  const copies=repeatFeature(walls,[g],g,[1060,880,1105],true);
  assert.deepEqual(copies.map(f=>f.gap),[1240,2200,3385]);
  copies[0].drop=300;assert.equal(copies[1].drop,150);assert.equal(g.drop,150);
  assert.throws(()=>repeatFeature(walls,[g],g,[100],false),/fit/);
});
