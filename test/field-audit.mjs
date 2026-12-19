import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {obstacleClearances,wallsFor,beamId,previewBeamId,commitBeamIds,bottomHeight,resolvedDuct,levels} from '../model.js';
import {commonDuctPlane,ductLevel} from '../guides.js';
import {roomFile,openRoomFile,surveyRevision,reviewRoom} from '../handoff.js';
import {measuredFrame} from '../placement.js';

const steps=rectangleWalls(5000,4000),walls=wallsFor(steps);
const room={type:'survey',site:'Test',slab:3000};
const duct={type:'feature',kind:'Duct',wall:0,run:400,side:1,span:1200,gap:450,width:300,depth:200,positionSource:'measured offsets'};
const beam={...duct,kind:'Beam',gap:1200,depth:250,underside:2650};

test('previewing height references does not change the checklist or the saved room',()=>{
  const beams=[{...beam},{...beam,gap:2200}];
  const revision=surveyRevision(walls,beams,room);
  const before=roomFile('Lab',[...steps,room,...beams]);
  previewBeamId(beams[0],'first');previewBeamId(beams[1],'second');
  commitBeamIds(beams);
  assert.equal(surveyRevision(walls,beams,room),revision);
  assert.equal(roomFile('Lab',[...steps,room,...beams]),before);
  const objects=[...beams,{...duct,heightReading:{from:'beam',beam:beamId(beams[1]),mm:150}}];
  assert.equal(bottomHeight(objects[2],3000,objects),2500);
  commitBeamIds(objects);
  assert.equal(beams[0].uid,undefined);
  assert.equal(beams[1].uid,'second');
  const loaded=openRoomFile(roomFile('Lab',[...steps,room,...objects])).actions.filter(f=>f.type==='feature');
  assert.equal(measuredFrame(steps,loaded,room).top,2450);
  assert.match(commonDuctPlane([resolvedDuct(loaded[2],3000,loaded)],3000),/2450 mm/);
});

test('a physically conflicting duct never produces a recommended installation height',()=>{
  for(const edit of [{heightReading:{from:'floor',mm:3300}},{heightReading:{from:'floor',mm:2900}},
    {drop:2950},{drop:400,heightReading:{from:'floor',mm:2450}},{drop:450,localSlab:0}]){
    const object={...duct,...edit};
    const resolved=resolvedDuct(object,3000,[object]);
    assert.doesNotMatch(ductLevel(resolved,3000),/Sunrooof top/);
    assert.match(commonDuctPlane([{drop:500},resolved],3000),/pending/);
    assert.throws(()=>measuredFrame(steps,[object],room),/duct height/);
    assert.ok(reviewRoom(walls,[object],room).some(i=>i.blocking));
  }
  const estimate={...duct,drop:500,approximate:true};
  assert.match(levels(estimate,3000),/pending/);
  assert.equal(measuredFrame(steps,[estimate],room).top,null);
});

test('stale tape and unresolved beam references lead to the right correction tools',()=>{
  const linked={...duct,heightReading:{from:'beam',beam:'gone',mm:200}};
  const reading={from:{x:400,y:450},to:{x:400,y:0},wall:0,mm:450};
  const review=f=>reviewRoom(walls,[f],room);
  assert.ok(review(linked).some(i=>i.blocking&&i.target==='height'&&i.index===0));
  assert.ok(review({...duct,drop:400,tapeReading:{...reading,mm:300}}).some(i=>i.blocking&&i.target==='tape'));
  assert.deepEqual(review({...duct,drop:400,tapeReading:reading}),[]);
  assert.deepEqual(review(beam),[]);
});

test('one beam mismatch is reported once without discarding competing measurements',()=>{
  const measured={...beam,drop:400,heightReading:{from:'slab',mm:400}};
  const checks=reviewRoom(walls,[measured],room);
  assert.equal(checks.length,1);
  assert.match(checks[0].text,/2600 mm.*2650 mm.*50 mm/);
  assert.ok(checks[0].blocking);
  const other={...measured,heightReading:{from:'floor',mm:2450}};
  assert.ok(reviewRoom(walls,[other],room).some(c=>c.text.includes('height reference')));
});

test('sub-resolution wall jitter displays as flush while actual crossings stay blocked',()=>{
  const base={...duct,drop:400,gap:3700};
  const edge={...base,gap:3700.000414685};
  const {fit,gaps}=obstacleClearances(walls,[edge],edge);
  assert.equal(fit.outside,0);
  assert.equal(gaps.find(g=>g.side==='Bottom').mm,0);
  assert.deepEqual(reviewRoom(walls,[edge],room),[]);
  assert.equal(edge.gap,3700.000414685);
  for(const extra of [.006,.01,8,11]){
    const checks=reviewRoom(walls,[{...base,gap:base.gap+extra}],room);
    assert.ok(checks.some(c=>c.blocking&&c.text.includes('outside W3')));
  }
});
