import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as engine from '../planner/src/engine.js';
import {placementChoices,exactProduct} from '../placement.js';
import {parseLength} from '../model.js';
const catalog=JSON.parse(readFileSync(new URL('../planner/data/catalog.json',import.meta.url)));
const choices=opts=>placementChoices(catalog,engine,opts);

test('Grid selection offers only catalogue combinations, including gaps in a family',()=>{
  assert.equal(choices({grid:{cols:4,rows:2}}).length,3);
  assert.equal(choices({grid:{cols:3,rows:1},family:'CL'}).length,0);
  assert.equal(choices({grid:{cols:8,rows:3},family:'MI'}).length,0);
  for(const d of catalog.designs)for(const c of d.colours)for(const size of d.sizes){
    const {cols,rows}=size;
    const [match]=choices({grid:{cols,rows},family:d.code,colours:{[d.code]:c.code}});
    const frame=exactProduct(catalog,engine,match.spec,{x:2500,y:3000});
    assert.deepEqual([frame.code,frame.finish,frame.w,frame.h],[size.code,c.code,match.w,match.h]);
  }
});

test('Available space uses the actual outside frame in either orientation without stretching it',()=>{
  const query='GR4B';
  const [{w,h}]=choices({query});
  assert.ok(w<h);
  assert.equal(choices({query,width:w,length:h})[0].spec.rotated,false);
  const [turned]=choices({query,width:h,length:w});
  assert.equal(turned.spec.rotated,true);
  assert.deepEqual([turned.w,turned.h],[h,w]);
  assert.equal(choices({query,width:w-.01,length:h}).length,0);
  assert.equal(choices({width:0}).length,0);
  assert.equal(choices({length:NaN}).length,0);
  assert.equal(choices({query,preferRotated:true})[0].spec.rotated,true);
  assert.equal(choices({query,width:w,preferRotated:true})[0].spec.rotated,false);
});

test('Bounded catalogue search works with mixed units, sorted by frame area',()=>{
  const width=parseLength('6 ft'),length=parseLength('280 cm');
  const matches=choices({width,length});
  assert.ok(matches.length>1);
  matches.forEach(({w,h},i)=>{
    assert.ok(w<=width&&h<=length);
    if(i)assert.ok(w*h<=matches[i-1].w*matches[i-1].h);
  });
});
