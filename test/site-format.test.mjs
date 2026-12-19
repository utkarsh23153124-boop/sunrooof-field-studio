import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';
import {setWallGap,fitBeamToWalls,obstacleClearances,wallsFor,requireBeamDrop,measuredBeamDrop,validateSprinklers,
  sprinklerMark,classicalOnly,addFeature,exportDxf,geometry} from '../model.js';

const steps=rectangleWalls(5000,6450);
steps[2].length-=6450*22/668;
steps[3].derived=true;
const walls=wallsFor(steps);
const beam={type:'feature',kind:'Beam',wall:0,span:5000,run:0,gap:537,width:262,side:1,
  fitWall:true,positionSource:'wall extent',clearanceMeasured:true,drop:375};
const room={type:'survey',site:'Example',slab:3400};
const head={type:'sidewall',level:2750,checked:true,branch:1,offset:180,station:1500,fromEnd:false,facing:1};

test('full span clears both corners on a taper without hiding the signed overlap',()=>{
  const old=obstacleClearances(walls,[],beam);
  assert.deepEqual(old.gaps.map(g=>Math.round(g.mm)),[-22,0,537,5651]);
  assert.ok(old.fit.outside>26);
  const next=fitBeamToWalls(walls,beam);
  const {fit,gaps}=obstacleClearances(walls,[],next);
  assert.equal(fit.outside,0);
  assert.deepEqual(gaps.map(g=>Math.round(g.mm)),[4,0,537,5651]);
  assert.ok(Math.abs(next.run-799*22/668)<1e-6);
  assert.equal(next.span+next.run,5000);
  assert.equal(next.width,262);
  assert.equal(beam.span,5000);
  const shifted=setWallGap(walls,[next],next,'Top',1600);
  assert.equal(shifted.gap,1600);
  assert.ok(shifted.span<next.span);
  assert.equal(obstacleClearances(walls,[],shifted).fit.outside,0);
  assert.deepEqual(openRoomFile(roomFile('Test',[room,...steps,next])).actions.at(-1),next);
});
test('manual run and open room do not auto-trim',()=>{
  const taped={...beam,fitWall:false};
  assert.equal(fitBeamToWalls(walls,taped),taped);
  assert.equal(fitBeamToWalls(walls.slice(0,3),beam),beam);
  assert.ok(reviewRoom(walls,[taped],room).some(c=>c.blocking&&c.field==='outside'));
});
test('beam drop is mandatory, including for previously saved incomplete surveys',()=>{
  for(const drop of [null,0,-100,3400,3700]){
    const f={...beam,drop};
    assert.throws(()=>requireBeamDrop(f,3400),/beam drop/);
  }
  const old={...fitBeamToWalls(walls,beam),drop:null};
  assert.ok(reviewRoom(walls,[old],room).some(c=>c.blocking&&c.missing?.some(m=>m.field==='drop')));
  assert.equal(measuredBeamDrop({...old,heightReading:{from:'floor',mm:3000}},3400),400);
  assert.equal(measuredBeamDrop({...old,heightReading:{from:'floor',mm:3000}},null),null);
  assert.equal(measuredBeamDrop({...beam,heightReading:{from:'slab',mm:300}},3400),null);
});
test('beam heads follow adjustments and preserve their chosen end in editable export',()=>{
  const host={...fitBeamToWalls(walls,beam),sprinklers:[head]};
  const m=sprinklerMark(walls,host,head);
  assert.equal(m.p.y,979);
  assert.equal(m.base.y,799);
  assert.equal(sprinklerMark(walls,{...host,gap:800},head).p.y,1242);
  assert.equal(classicalOnly([host]),false);
  const hanging={...head,type:'pendent',branch:0,offset:0,fromEnd:true};
  host.sprinklers.push(hanging);
  assert.equal(classicalOnly([host]),true);
  assert.equal(sprinklerMark(walls,host,hanging).p.x,3500);
  assert.doesNotThrow(()=>addFeature(walls,[],host));
  assert.throws(()=>validateSprinklers(walls,{...host,sprinklers:[{...head,branch:0,offset:0}]}));
  assert.deepEqual(openRoomFile(roomFile('Test',[room,...steps,host])).actions.at(-1),host);
  assert.match(exportDxf(geometry(steps,[host],3400)),/Classical only/);
});
test('wall projection is measured from the actual wall and survives reopen',()=>{
  const f={kind:'Sprinkler',type:'feature',pointOnly:true,wall:1,run:3000,span:0,width:0,side:1,gap:180,
    sprinklers:[{type:'sidewall',branch:0,offset:0,checked:true,level:2700,facing:1}]};
  const mark=sprinklerMark(walls,f,f.sprinklers[0]);
  assert.deepEqual(mark.p,{x:4820,y:3000});
  assert.deepEqual(mark.base,{x:5000,y:3000});
  assert.deepEqual(openRoomFile(roomFile('Test',[room,...steps,f])).actions.at(-1),f);
});
