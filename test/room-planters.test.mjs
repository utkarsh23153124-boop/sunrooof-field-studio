import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {panels} from '../planner/src/panel-geometry.js';
import {basket,hanger,setPlanterFinish,hangingGarden,planterAnchors,gardenLayout} from '../room-planters.js';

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
    assert.ok(list.length>=1&&list.length<=10);
    assert.deepEqual(list,planterAnchors({unit,lines}));
    for(const [i,p] of list.entries())for(const q of list.slice(i+1))
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=665);
    for(const a of list){
      assert.equal(a.alongX,!rotated);
      assert.ok(lines.some(l=>a.x>=l.from[0]&&a.x<=l.to[0]&&a.z>=l.from[1]&&a.z<=l.to[1]));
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
  for(const mesh of [basket(),hanger(0),hanger(1),hanger(2),...Array.from({length:3},(_,i)=>hangingGarden(i))]){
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

test('Rounded liner has a broad rim and a closed curved base with continuous fibre mapping',()=>{
  const mesh=basket(),{position:p,uv}=mesh.attributes;
  assert.equal(uv.count,p.count);
  assert.ok(uv.array.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
  const radii=[];
  for(let i=0;i<p.count;i++)radii.push([p.getY(i),Math.hypot(p.getX(i),p.getZ(i))]);
  const radiusAt=h=>Math.max(...radii.filter(([y])=>Math.abs(y-h)<4).map(([,r])=>r));
  assert.ok(radiusAt(-142)<40);
  assert.ok(radiusAt(-100)>95&&radiusAt(-100)<115);
  assert.ok(radiusAt(0)>145);
  mesh.dispose();
});

test('Chains meet the crossbar above the leaves with a shared rim at each hanging length',()=>{
  const rises=new Set();
  for(let seed=0;seed<3;seed++){
    const wire=hanger(seed),leaves=hangingGarden(seed);
    wire.computeBoundingBox();leaves.computeBoundingBox();
    assert.ok(wire.boundingBox.min.y < -137);
    assert.ok(wire.boundingBox.max.y > leaves.boundingBox.max.y+65);
    assert.ok(leaves.boundingBox.min.y < -190);
    assert.ok(leaves.attributes.uv.array.every(Number.isFinite));
    rises.add(wire.boundingBox.max.y);
    wire.dispose();leaves.dispose();
  }
  assert.equal(rises.size,3);
});

test('Planter finish and visibility are independent of the site or client camera',()=>{
  const coir={},colour={set(v){this.value=v;}};
  const planter={color:colour,map:coir},group={userData:{planter,coir}};
  for(const finish of ['coir','ivory','clay','none','coir']){
    setPlanterFinish(group,finish);
    assert.equal(group.visible,finish!=='none');
    if(group.visible)assert.equal(planter.map,finish==='coir'?coir:null);
  }
  assert.equal(colour.value,'#ffffff');
});

test('Green arrays stagger extra pots, respect neighbouring frames and cap the room budget',()=>{
  const rows=Array.from({length:9},(_,j)=>{
    const x=j*1800;
    return {unit:{family:j===0?'CL':'GR',x,y:0,w:1800,h:3300},
      lines:Array.from({length:15},(_,k)=>({from:[x,k*220],to:[x+1800,k*220]}))};
  });
  const layout=gardenLayout(rows),pots=[...layout.values()].flat();
  assert.equal(layout.has(rows[0]),false);
  assert.equal(layout.size,8);
  assert.equal(pots.length,16);
  assert.deepEqual(gardenLayout(structuredClone(rows)),layout);
  assert.ok(new Set(pots.map(p=>p.x%1800)).size>8);
  for(const [i,p] of pots.entries())for(const q of pots.slice(i+1))
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=605);
});

test('walking meshes keep the same planter bounds with less than half the triangles',()=>{
  for(let seed=0;seed<3;seed++){
    let staticCount=0,movingCount=0;
    for(const make of [v=>basket(v),v=>hanger(seed,v),v=>hangingGarden(seed,v)]){
      const a=make(false),b=make(true);
      staticCount+=a.index.count;
      movingCount+=b.index.count;
      for(const attr of Object.values(b.attributes))assert.ok(attr.array.every(Number.isFinite));
      assert.ok(b.index.array.every(i=>i<b.attributes.position.count));
      a.computeBoundingBox();b.computeBoundingBox();
      for(const k of ['min','max'])assert.ok(a.boundingBox[k].distanceTo(b.boundingBox[k])<12);
      a.dispose();b.dispose();
    }
    assert.ok(movingCount<staticCount/2);
  }
});
