import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry} from '../model.js';
import {inspectRoom,slice,walkable} from '../room-inspect.js';

const survey=(objects,design,slab=3092,walls=rectangleWalls(4500,4100))=>
  inspectRoom(geometry(walls,objects,slab),objects,slab,design);
const feature=(kind,patch)=>({type:'feature',kind,run:300,span:1200,wall:0,gap:0,width:170,side:1,...patch});
const beam=feature('Beam',{drop:70,width:430,span:3300});
const pipe=feature('Pipe',{drop:205});
test('Kitchen levels remain unchanged in the presence of a potential clash',()=>{
  const a=survey([beam,pipe]);
  assert.deepEqual(a.issues.map(i=>[i.why,i.mm]),[['Possible overlap',35]]);
  assert.equal(a.byFeature.get(beam).lo,3022);
  assert.equal(a.byFeature.get(pipe).hi,3057);
  assert.equal(survey([beam,{...pipe,gap:431}]).issues.length,0);
});
test('Concave room cuts leave the notch empty',()=>{
  const pts=[[0,0],[8,0],[8,10],[6,10],[6,2],[2,2],[2,10],[0,10]].map(([x,y])=>({x,y}));
  assert.deepEqual(slice(pts,'y',3),[[0,2],[6,8]]);
});
test('A duct with no depth cannot certify any intersection',()=>{
  const duct=feature('Duct',{drop:405});
  const a=survey([duct,beam]);
  assert.equal(a.byFeature.get(duct).reason,'Depth unknown');
  assert.equal(a.byFeature.get(duct).hi,null);
  assert.equal(a.issues[0].status,'review');
});
test('Interior positions exclude columns, voids and exterior',()=>{
  const a=survey([feature('Column',{height:3092})]);
  assert.equal(walkable(a,{x:500,y:80}),false);
  assert.equal(walkable(a,{x:1000,y:1000}),true);
  assert.equal(walkable(a,{x:-20,y:1000}),false);
});
const product=(patch={},y=20)=>({origin:{x:0,y:0},angle:0,top:2972,slab:3092,underBeams:true,
  panels3d:[{unit:{x:600,y,w:1000,h:900,code:'CL'},drop:330}],...patch});
for(const offset of [-.1,0,.1]){
  test('Proposed top around beam and duct clearance '+offset,()=>{
    for(const k of ['Duct','Beam']){
      const a=survey([{...beam,kind:k}],product({top:2972-offset}));
      assert.equal(a.issues[0].status,offset<0?'bad':'review');
      assert.equal(a.items.at(-1).lo,null);
    }
  });
  test('Duct side and finished height thresholds '+offset,()=>{
    const a=survey([{...beam,kind:'Duct'}],product({},430+152.4+offset));
    assert.equal(a.issues.some(i=>i.why==='Side gap'),offset<0);
    const b=survey([],product({top:null,slab:2438.4+330+offset}));
    assert.equal(b.issues.some(i=>i.why==='Below minimum height'),offset<0);
  });
}
test('Under-beam is opt-in',()=>{
  assert.equal(survey([beam],product({underBeams:false})).issues[0].status,'bad');
});
test('100 deterministic rotated room and depth combinations retain geometry and heights',()=>{
  for(let n=0;n<100;n++){
    const walls=rectangleWalls(3800+n*19,2900+n*12).map(w=>({...w,angle:w.angle+(n*23)%360}));
    const objects=[{...beam,wall:n%4,width:225+n,span:2150},{...pipe,wall:n%4,width:75+n,drop:200+n%8},
      feature('Column',{wall:(n+2)%4,height:3092,gap:200}),feature('SunkenSlab',{gap:740,drop:210,wall:n%4})];
    const before=JSON.stringify({walls,objects});
    const a=survey(objects,null,3092,walls);
    assert.equal(JSON.stringify({walls,objects}),before);
    assert.equal(a.items.length,8);
    assert.equal(a.byFeature.get(objects[1]).hi,3092-(200+n%8)+75+n);
    assert.ok(a.issues.some(i=>i.a.f===objects[1]&&i.b.f===objects[0]&&i.point));
  }
});
test('AIPL local slab mismatch is flagged and kept out of resolved clearance checks',()=>{
  const conflicting={...beam,localSlab:3266,drop:400,underside:2872,heightReading:{from:'slab',mm:400}};
  const a=survey([conflicting,pipe],null,3262);
  assert.equal(a.byFeature.get(conflicting).lo,2866);
  assert.equal(a.byFeature.get(conflicting).reason,'Check height references');
  assert.equal(a.issues[0].status,'review');
  assert.equal(a.issues[0].mm,undefined);
  assert.equal(conflicting.underside,2872);
});
