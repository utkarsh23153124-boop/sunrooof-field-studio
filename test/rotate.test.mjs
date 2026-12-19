import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {rotatePlacement,fitBeamAxis,fitRunFaces,footprint,wallsFor,obstacleClearances,straightFrame,splitRun} from '../model.js';
import {roomFile,openRoomFile} from '../handoff.js';

const steps=rectangleWalls(5000,3300);
const room=wallsFor(steps);
const fixed={type:'feature',kind:'Beam',wall:0,width:400,span:3200,run:0,gap:0,side:1,drop:300,
  rotation:0,fitWall:false,positionSource:'measured offsets'};
const full={...fixed,fitWall:true,span:5000,followFaces:true,clearanceMeasured:true,positionSource:'wall extent'};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const inside=(walls,f)=>assert.equal(obstacleClearances(walls,[],f).fit.outside,0);

test('Fixed beams against a wall or far corner turn inside without shrinking or retaining verified offsets',()=>{
  for(const gap of [0,2900]){
    for(const run of [0,1800]){
      const turned=rotatePlacement(room,{...fixed,gap,run,tapeReading:{wall:1,mm:0}});
      assert.equal(turned.rotation,90);
      near(turned.gap,gap?100:0);
      near(turned.run,run+1800);
      assert.equal(turned.positionSource,'placed on plan');
      assert.equal(turned.tapeReading,undefined);
      assert.equal(turned.span,3200);
      assert.equal(turned.drop,300);
      assert.equal(turned.width,400);
      inside(room,turned);
      const back=rotatePlacement(room,turned);
      inside(room,back);
      near(back.run,run);
      assert.equal(back.rotation,0);
    }
  }
});

test('Rotation preserves the centre while space permits, including a reversed wall',()=>{
  const item={...fixed,wall:2,run:620,gap:1450};
  const turned=rotatePlacement(room,item);
  const center=f=>straightFrame(room,f).at(f.span/2,f.width/2);
  near(center(item).x,center(turned).x);near(center(item).y,center(turned).y);
  inside(room,turned);
});

test('Auto-fit rotates across a rectangular bay, and reopens with its fittings and drop',()=>{
  const sprinklers=[{type:'pendent',station:700,branch:0,offset:0,level:2800,facing:1,fromEnd:false,checked:true}];
  const turned=rotatePlacement(room,{...full,sprinklers});
  assert.equal(turned.span,3300);assert.equal(turned.gap,2300);
  assert.equal(turned.clearanceMeasured,false);assert.equal(turned.fitWall,true);
  assert.deepEqual(turned.sprinklers,sprinklers);inside(room,turned);
  const reopened=openRoomFile(roomFile('Turn',[...steps,turned])).actions.at(-1);
  assert.deepEqual(reopened,turned);
  const back=rotatePlacement(room,reopened);
  near(back.span,5000);near(back.drop,300);
  assert.throws(()=>rotatePlacement(room,{...full,sprinklers:[{...sprinklers[0],station:4000}]}),/sprinkler|station|outside|position/i);
});

test('A locked beam cannot be silently resized. Auto-fit is a separate choice on the turned axis',()=>{
  const long={...fixed,span:4500};
  assert.throws(()=>rotatePlacement(room,long),/Auto-fit/);
  assert.equal(long.span,4500);
  const fit=fitBeamAxis(room,long);
  near(fit.span,3300);inside(room,fit);
  assert.equal(fitBeamAxis(room,rotatePlacement(room,fixed)).span,3300);
});

test('A tapered room refits both ends, while a cut piece retains its angled end on rotation',()=>{
  const steps=rectangleWalls(5000,5000);
  steps[2].length=7000;steps[3].derived=true;
  const walls=wallsFor(steps),initial=fitRunFaces(walls,{...full,gap:600});
  const across=rotatePlacement(walls,initial);
  near(across.span,5000);inside(walls,across);
  const back=rotatePlacement(walls,across);
  assert.ok(back.mitres.some(Boolean));inside(walls,back);
  const cut=splitRun(walls,initial,2100).pieces[0];
  const turned=rotatePlacement(walls,cut);
  inside(walls,turned);assert.deepEqual(turned.mitres,cut.mitres);
  const edges=f=>footprint(walls[f.wall],f).map((p,i,a)=>Math.hypot(p.x-a[(i+1)%4].x,p.y-a[(i+1)%4].y));
  edges(cut).forEach((v,i)=>near(v,edges(turned)[i]));
});
