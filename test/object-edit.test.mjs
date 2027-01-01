import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue,pipeKinds,runKinds,flushKinds,fullHeightKinds} from '../model.js';
import {objectReadings} from '../field-flow.js';

const cases=[
  [['WallFace'],['end0','end1','end2','end3']],
  [['Column','Partition','Wardrobe'],['pWidth','pSpan','p_height']],
  [['Lift','Stair','Pool'],['pWidth','pSpan']],
  [['Beam'],['pWidth','p_drop','pSpan']],
  [['Door','Opening'],['pSpan','p_height']],
  [['Window'],['pSpan','p_height','p_sill']],
  [['WallCutout'],['pSpan','p_height','p_topDrop']],
  [['Sprinkler','Detector','Fan'],['pWidth','p_drop']],
  [['AC'],['pWidth','pSpan','levelMm']],
  [['Duct'],['pWidth','pSpan','p_depth','p_drop']],
  [['SunkenSlab','Girder','Lintel','SlidingTrack','Grille','CableTray','Ceiling','Cove','Trapdoor','Channel','Other',
    'Pipe','ACPipe','WaterPipe','FirePipe','PlumbingPipe','Conduit'],['pWidth','pSpan','p_drop']]
];
test('every catalogue entry has one primary set of tape readings',()=>{
  assert.deepEqual(cases.flatMap(([kinds])=>kinds).sort(),Object.keys(catalogue).sort());
});
for(const [kinds,ids] of cases)for(const kind of kinds)test(kind+' shows the original fields without offsets',()=>{
  assert.deepEqual(objectReadings({kind}),ids);
  if(runKinds.has(kind)){
    assert.deepEqual(objectReadings({kind,fitWall:true}),ids.filter(id=>id!=='pSpan'));
    assert.deepEqual(objectReadings({kind,fitWall:true},{more:true}),ids);
  }
});
test('automatic height and linked fixtures omit calculated inputs',()=>{
  for(const kind of fullHeightKinds)assert.deepEqual(objectReadings({kind,roomLevel:'full',height:3000}),['pWidth','pSpan']);
  for(const kind of flushKinds)assert.deepEqual(objectReadings({kind,roomLevel:'slab'}),objectReadings({kind}).filter(id=>!['p_drop','levelMm'].includes(id)));
  assert.deepEqual(objectReadings({kind:'Column',shape:'round',roomLevel:'full'}),['pWidth']);
  assert.deepEqual(objectReadings({kind:'Duct',section:'round',depth:150}),['pWidth','pSpan','p_drop']);
});
test('a reference change leaves one height input and preserves independent check readings',()=>{
  for(const from of ['floor','slab','beam','sunken']){
    for(const kind of pipeKinds)assert.deepEqual(objectReadings({kind,fitWall:true},{from}),['pWidth','p_drop']);
    const ids=objectReadings({kind:'Girder',fitWall:true,depth:250,localSlab:3200,underside:2800},{from});
    assert.equal(ids.includes('p_underside'),from!=='floor');
    assert.equal(ids.includes('levelMm'),from!=='slab');
    assert.equal(ids.includes('p_drop'),from==='slab');
    assert.ok(ids.includes('p_depth')&&ids.includes('p_localSlab'));
  }
  assert.deepEqual(objectReadings({kind:'Pool',depth:400}),['pWidth','pSpan','p_depth']);
});

test('an explicit square uses one width until the surveyor opens the placement tools',()=>{
  for(const kind of ['Column','AC']){
    const square={kind,sameSides:true,roomLevel:kind==='AC'?'slab':'full'};
    assert.deepEqual(objectReadings(square),['pWidth']);
    assert.deepEqual(objectReadings(square,{more:true}),['pWidth','pSpan']);
  }
});

test('only explicitly square measurements share a width in plan and 3D',()=>{
  for(const kind of ['Column','AC']){
    const f={kind,roomLevel:kind==='AC'?'slab':'full',width:350,span:350};
    assert.deepEqual(objectReadings(f),['pWidth','pSpan']);
    assert.deepEqual(objectReadings({...f,sameSides:true}),['pWidth']);
    assert.deepEqual(objectReadings({...f,sameSides:true,span:360}),['pWidth','pSpan']);
  }
  assert.deepEqual(objectReadings({kind:'Beam',sameSides:true}),['pWidth','p_drop','pSpan']);
});
