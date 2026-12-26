import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {panels} from '../planner/src/panel-geometry.js';
import {rails,ceilingSurface} from '../room-panels.js';

const {designs}=JSON.parse(readFileSync(new URL('../planner/data/catalog.json',import.meta.url)));
for(const family of designs)for(const rotated of [true,false]){
  test(family.name+' 3D openings fill the catalogue footprint once, rotated = '+rotated,()=>{
    for(const size of family.sizes)for(const colour of family.colours){
      const {rowsSide,colsSide}=size.outerByColour?.[colour.code]??size.outer;
      const u={...size,x:231.2,y:-345.25,rotated,w:rotated?rowsSide:colsSide,h:rotated?colsSide:rowsSide};
      const bays=panels(u);
      const parts=[...bays,...rails(u,bays)];
      const sum=parts.reduce((a,b)=>a+b.w*b.h,0);
      assert.ok(Math.abs(sum-u.w*u.h)<1e-5,size.code);
      for(const [i,b] of parts.entries()){
        assert.ok(b.w>0&&b.h>0&&b.x>=u.x-.0001&&b.y>=u.y-.0001);
        assert.ok(b.x+b.w<=u.x+u.w+.0001&&b.y+b.h<=u.y+u.h+.0001);
        for(const r of parts.slice(0,i)){
          const x=Math.min(b.x+b.w,r.x+r.w)-Math.max(b.x,r.x);
          const y=Math.min(b.y+b.h,r.y+r.h)-Math.max(b.y,r.y);
          assert.ok(x<.0001||y<.0001,size.code);
        }
      }
    }
  });
}
const floor=[{x:0,y:0},{x:5000,y:0},{x:5000,y:4000},{x:3000,y:4000},{x:3000,y:2500},{x:0,y:2500}];
const a={level:2700,points:[{x:250,y:800},{x:900,y:150},{x:1550,y:800},{x:900,y:1450}]};
const b={level:2700,points:a.points.map(p=>({...p,x:p.x+2000}))};
test('finished ceiling leaves both rotated openings clear in a notched room',()=>{
  const geo=ceilingSurface(floor,[a,b]);
  assert.ok(geo);
  const pos=geo.attributes.position,ix=geo.index.array;
  for(let i=0;i<ix.length;i+=3){
    const vertices=Array.from(ix.slice(i,i+3),j=>({x:pos.getX(j),z:pos.getZ(j)}));
    assert.equal(pos.getY(ix[i]),2701);
    for(const cx of [900,2900]){
      const sides=vertices.map((v,k)=>{
        const next=vertices[(k+1)%3];
        return (next.x-v.x)*(800-v.z)-(next.z-v.z)*(cx-v.x);
      });
      assert.ok(sides.some(n=>n<0)&&sides.some(n=>n>0));
    }
  }
  geo.dispose();
});
test('no invented level or invalid opening over the notch',()=>{
  assert.equal(ceilingSurface(floor,[]),undefined);
  assert.equal(ceilingSurface(floor,[a,{...b,level:2600}]),undefined);
  assert.equal(ceilingSurface(floor,[{...a,points:a.points.map(p=>({...p,y:p.y+2400}))}]),undefined);
});
