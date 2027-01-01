import test from 'node:test';
import assert from 'node:assert/strict';
import {beamReading,oppositeBeamReading,bottomHeight,requireSiteMeasurements,measuredBeamDrop} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {openRoomFile,roomFile} from '../handoff.js';
import {hindi} from '../field-language.js';
import {lessonFor} from '../measurement-lessons.js';

const beam={type:'feature',kind:'Beam',wall:0,run:0,side:1,gap:0,width:650,span:4600,fitWall:true,
  heightReading:{from:'floor',mm:640},underside:640,beamUnits:{width:'mm',level:'mm'}};

test('Reopen the measured face of a beam including legacy files with a single reading',()=>{
  assert.deepEqual(beamReading({drop:450}),{from:'slab',mm:450});
  assert.deepEqual(beamReading({underside:2400}),{from:'floor',mm:2400});
  assert.deepEqual(beamReading({drop:450,underside:2550}),{from:'slab',mm:450});
  assert.deepEqual(beamReading({...beam,drop:9360}),{from:'floor',mm:640});
  assert.equal(beamReading({}).mm,null);
  const ss={from:'sunken',slabId:'ss1',mm:240};
  assert.deepEqual(beamReading({heightReading:ss}),ss);
  assert.equal(oppositeBeamReading(ss,3000),null);
});

test('Switching between beam depth and floor height preserves the physical underside',()=>{
  for(const slab of [10000,3000,2540.25]){
    const fromSlab=oppositeBeamReading(beamReading(beam),slab);
    assert.equal(fromSlab.mm,slab-640);
    assert.deepEqual(oppositeBeamReading(fromSlab,slab),beam.heightReading);
    assert.equal(bottomHeight({heightReading:fromSlab},slab),640);
    assert.equal(measuredBeamDrop(beam,slab),fromSlab.mm);
  }
  assert.equal(oppositeBeamReading(beam.heightReading,null),null);
  for(const mm of [null,-1,0,3000,NaN,Infinity]){
    assert.equal(oppositeBeamReading({from:'slab',mm},3000).mm,null);
    assert.throws(()=>requireSiteMeasurements({...beam,underside:null,heightReading:{from:'slab',mm}},3000));
  }
});

test('Reopening a room preserves tape units, dimensions, placement and measurement reference',()=>{
  const file=roomFile('Hall',[{type:'survey',site:'Hall',slab:10000},...rectangleWalls(4600,3500),beam]);
  const result=openRoomFile(file).actions.find(a=>a.kind==='Beam');
  for(const key of Object.keys(beam))assert.deepEqual(result[key],beam[key]);
  assert.equal(measuredBeamDrop(result,10000),9360);
});

test('Beam edit guidance distinguishes floor from slab in both languages',()=>{
  const label='Beam depth · Slab to bottom';
  assert.match(hindi(label),/बीम की गहराई/);
  assert.match(hindi('Floor to bottom of beam'),/फर्श से बीम/);
  assert.equal(lessonFor({id:'tap_p_drop',object:'Beam',label}),'beam');
  assert.equal(lessonFor({id:'tap_levelMm',object:'Beam',label:'Floor to bottom of beam'}),'beamFloor');
});
