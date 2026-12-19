import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,columnSplit,footprint,closingWall,obstacleClearances} from '../model.js';

const steps=[{rise:0,length:8000,angle:0},{rise:0,length:8000,angle:90},{rise:0,length:10000,angle:180}];
const walls=wallsFor([...steps,closingWall(wallsFor(steps).at(-1).end)]);
const beam={type:'feature',kind:'Beam',wall:1,side:1,span:8000,width:800,gap:2400,run:0,fitWall:true,drop:450};
const column={...beam,kind:'Column',run:1600,span:800,height:3000};
test('cut a full vertical beam on both column faces in a trapezoidal room',()=>{
  const cut=columnSplit(walls,beam,column);
  assert.deepEqual(cut.names,['top','bottom']);
  assert.deepEqual(cut.lengths,[1600,5600]);
  assert.deepEqual(cut.pieces.map(p=>[p.run,p.span,p.drop,p.fitWall]),[[0,1600,450,false],[2400,5600,450,false]]);
  assert.deepEqual(obstacleClearances(walls,[],beam).gaps.map(g=>Math.round(g.mm)),[5800,2400,0,0]);
  assert.equal(column.span,800);
});
test('tangent, empty intersection and end-only cuts leave the beam alone',()=>{
  for(const option of [{gap:3200},{gap:8000},{run:0},{run:7800}])assert.equal(columnSplit(walls,beam,{...column,...option}),null);
});
test('two-end and circular footprints cut in the direction of the measured run',()=>{
  const free={...beam,wall:0,freeRun:true,outline:[{x:5600,y:8000},{x:5600,y:0},{x:4800,y:0},{x:4800,y:8000}]};
  const cut=columnSplit(walls,free,{...column,shape:'round'});
  assert.deepEqual(cut.names,['bottom','top']);
  assert.deepEqual(cut.lengths,[5600,1600]);
  assert.deepEqual(footprint(walls[0],cut.pieces[0])[1],{x:5600,y:2400});
});
