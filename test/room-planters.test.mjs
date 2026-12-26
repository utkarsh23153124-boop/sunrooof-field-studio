import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {panels} from '../planner/src/panel-geometry.js';
import {ceramic,hangingGarden,planterAnchors} from '../room-planters.js';

const {designs}=JSON.parse(readFileSync(new URL('../planner/data/catalog.json',import.meta.url)));
const green=designs.find(d=>d.code==='GR');
test('Green planters follow crossbars on all sizes, finishes and rotations',()=>{
  for(const s of green.sizes)for(const c of green.colours)for(const rotated of [false,true]){
    const {colsSide:w,rowsSide:h}=s.outerByColour?.[c.code]??s.outer;
    const unit={...s,family:'GR',x:105.5,y:-890,rotated,w:rotated?h:w,h:rotated?w:h};
    const lines=panels(unit).flatMap(b=>Array.from({length:13},(_,i)=>{
      const x=b.x+(i+1)*b.w/14,y=b.y+(i+1)*b.h/14;
      return rotated?{from:[x,b.y],to:[x,b.y+b.h]}:{from:[b.x,y],to:[b.x+b.w,y]};
    }));
    const before=structuredClone({unit,lines});
    const list=planterAnchors({unit,lines});
    assert.ok(list.length>=1&&list.length<=2);
    assert.equal(planterAnchors({unit,lines},true).length,1);
    for(const a of list){
      assert.equal(a.alongX,!rotated);
      assert.ok(lines.some(l=>(l.from[0]+l.to[0])/2===a.x&&(l.from[1]+l.to[1])/2===a.z));
      assert.ok(Math.min(a.x-unit.x,unit.x+unit.w-a.x,a.z-unit.y,unit.y+unit.h-a.z)>=207);
    }
    assert.deepEqual({unit,lines},before);
  }
});
test('Other families and missing crossbars have no planters',()=>{
  for(const family of ['CL','MI'])assert.deepEqual(planterAnchors({unit:{family},lines:[{}]}),[]);
  assert.deepEqual(planterAnchors({unit:{family:'GR'},lines:[]}),[]);
});
test('Pot and vine mesh attributes are finite and geometry is repeatable',()=>{
  for(const mesh of [ceramic(),...Array.from({length:3},(_,i)=>hangingGarden(i))]){
    for(const k of ['position','normal','color']){
      assert.ok(mesh.attributes[k].array.every(Number.isFinite));
      assert.equal(mesh.attributes[k].count,mesh.attributes.position.count);
    }
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
    assert.ok(mesh.index.count/3<7000);
    mesh.dispose();
  }
  assert.deepEqual(hangingGarden(1).attributes.position.array,hangingGarden(1).attributes.position.array);
});
