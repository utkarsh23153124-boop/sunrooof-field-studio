import test from 'node:test';
import assert from 'node:assert/strict';
import {panelSources,roomLight,daylightDirection} from '../room-finishes.js';

const design={
  origin:{x:127,y:-340},angle:90,slab:3200,
  panels3d:[{unit:{x:150,y:250,w:1200,h:900},drop:325}]
};
test('Room light follows rotated product centres without changing the design',()=>{
  const before=structuredClone(design);
  const [{pose:[x,z,c,s],size}]=panelSources(design);
  assert.ok(Math.abs(x+573)<1e-7&&Math.abs(z-410)<1e-7);
  assert.ok(Math.abs(c)<1e-7&&s===1);
  assert.deepEqual(size.toArray(),[600,450,2875]);
  assert.equal(panelSources({...design,top:2975})[0].size.z,2885);
  assert.deepEqual(before,design);
});
test('Client and before views reset the same uniform state, including multi-portion layouts',()=>{
  const light=roomLight(),mat={};
  light.bind(mat,true);
  const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
  mat.onBeforeCompile(shader);
  const u=shader.uniforms;
  const sources=panelSources({...design,panels3d:Array(12).fill(design.panels3d[0])});
  light.update(sources,true,.1);
  assert.equal(u.panelCount.value,8);
  assert.equal(u.panelPose.value.length,32);
  const day=u.panelTint.value.clone();
  light.update(sources,false,.2);
  assert.notDeepEqual(u.panelTint.value,day);
  light.update(panelSources(null),true,0);
  assert.equal(u.panelCount.value,0);
  assert.equal(u.floorSheen.value,0);
});

test('Daylight follows the biggest glazed opening and turns with the wall',()=>{
  assert.equal(daylightDirection([]),null);
  const main={nx:0,nz:-1,offset:500,area:1200000};
  const small={nx:1,nz:0,offset:-200,area:100000};
  const a=daylightDirection([small,main]),b=daylightDirection([main,small]);
  assert.deepEqual(a,b);
  assert.ok(a.x<0&&a.y>0&&a.z<0);
  assert.ok(Math.abs(a.length()-1)<1e-8);
  const rotated=daylightDirection([{...main,nx:1,nz:0}]);
  assert.ok(Math.hypot(rotated.x+a.z,rotated.y-a.y,rotated.z-a.x)<1e-12);
  const other=daylightDirection([{...main,offset:-500}]);
  assert.deepEqual(other.toArray(),[-a.x,a.y,a.z]);
});
