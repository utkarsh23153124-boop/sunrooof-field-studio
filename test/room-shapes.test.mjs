import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeNames,template,shapeArea,shapeActions,shapeEdges,resizeSide,slideSide,pendingEdges,rotateShape,resizeTemplate} from '../room-shapes.js';
import {addFeature,wallsFor,checkStraightBoundary,geometry,distance} from '../model.js';
import {roomMesh} from '../room-preview.js';
import {openingSymbols} from '../openings.js';

function validate(state){
  const {walls,openings}=shapeActions(state);
  const w=wallsFor(walls);
  assert.ok(distance(w.at(-1).end,w[0].start)<1e-6);
  checkStraightBoundary(w);
  for(const f of openings)addFeature(w,[],f);
  assert.ok(shapeArea(state)>0);
}
for(const name of shapeNames)test(name+' · all walls rotate, slide, measure and open independently',()=>{
  const seed=template(name);
  let s=seed;
  for(let turn=0;turn<4;turn++){
    const edges=shapeEdges(s);
    assert.ok(shapeActions(s).walls.every(w=>w.approximate));
    for(const {i,length} of edges){
      validate({...s,open:[i]});
      validate(slideSide(s,i,-73));
      const resized=resizeSide(s,i,length+163.7);
      validate(resized);
      assert.ok(Math.abs(shapeEdges(resized)[i].length-length-163.7)<1e-6);
      assert.ok(!pendingEdges(resized).some(e=>e.i===i));
    }
    let measured=s;
    for(const e of edges)measured=resizeSide(measured,e.i,e.length);
    assert.equal(pendingEdges(measured).length,0);
    assert.equal(shapeArea(s),shapeArea(seed));
    s=rotateShape(s);
  }
  assert.deepEqual(s,seed);
});
test('L shape · two sides calculated from four readings and saved edit keeps closure',()=>{
  let s=template('L shape');
  [5600,2200,3200,1800].forEach((n,i)=>s=resizeSide(s,i,n));
  assert.deepEqual(shapeEdges(s).map(e=>e.length),[5600,2200,3200,1800,2400,4000]);
  assert.equal(pendingEdges(s).length,0);
  assert.equal(shapeArea(s),16640000);
  const w=wallsFor(shapeActions(s).walls);
  assert.deepEqual(resizeTemplate(w,0,5900),[5900,2200,3500,1800,2400,4000]);
  assert.throws(()=>resizeSide(s,0,0));
  assert.throws(()=>resizeSide(s,3,NaN));
  assert.equal(resizeTemplate(w.slice(1),0,5500),undefined);
});
test('Square needs one reading, a dragged size must be remeasured',()=>{
  const s=resizeSide(template('Square'),2,1100);
  assert.deepEqual(shapeEdges(s).map(e=>e.length),[1100,1100,1100,1100]);
  assert.equal(pendingEdges(s).length,0);
  assert.deepEqual(pendingEdges(slideSide(s,1,100)).map(e=>e.i),[0,2]);
});
test('Preview keeps real openings, marks missing heights, never mutates geometry',()=>{
  const {walls,openings}=shapeActions({...template('Rectangle'),open:[1]});
  openings.push({type:'feature',kind:'Window',wall:0,run:300,span:1200,height:1400,sill:900},
    {type:'feature',kind:'Beam',wall:0,run:0,span:4800,width:230,gap:300,drop:450,side:1},
    {type:'feature',kind:'Column',wall:2,run:50,span:150,width:150,gap:0,side:1});
  const scene=geometry(walls,openings,3100),raw=JSON.stringify(scene);
  const mesh=roomMesh(scene,openings,3100);
  assert.equal(mesh.omitted,1);
  assert.ok(mesh.faces.some(p=>p.pts.some(q=>q[2]===2650)));
  assert.ok(mesh.faces.some(p=>p.pts.some(q=>q[2]===2300)));
  assert.equal(JSON.stringify(scene),raw);
});
test('Window symbols keep the measured span',()=>{
  const walls=wallsFor(shapeActions(template('Rectangle')).walls);
  const feature={kind:'Window',wall:0,run:130,span:900};
  for(const pane of ['plain','panel','sliding','french']){
    const symbols=openingSymbols(walls,[{feature:{...feature,pane}}]);
    assert.ok(symbols.length>=4);
    assert.ok(symbols.every(p=>p.points.every(a=>a.x>=130&&a.x<=1030)));
    assert.equal(symbols.some(p=>!!p.bulge),pane==='french');
  }
});

test('Kitchen Designer custom room vertices share the same step and notches',()=>{
  assert.deepEqual(shapeEdges(template('Step')).map(e=>e.start),
    [[0,0],[3300,0],[3300,3360],[4800,3360],[4800,6180],[1200,6180],[1200,3360],[0,3360]]);
  assert.equal(shapeArea(template('U shape')),4200*3900-1400*1000);
  assert.equal(shapeArea(template('Bay')),4200*3000+1400*900);
});

test('Preview uses the measured underside and outside diameter, skips unknown heights',()=>{
  const {walls}=shapeActions(template('Rectangle'));
  const pipe={kind:'Pipe',wall:0,run:500,span:1430,width:170,gap:350,side:1,drop:205};
  const objects=[pipe,{...pipe,run:2600,drop:null}];
  const mesh=roomMesh(geometry(walls,objects,3092),objects,3092);
  assert.equal(mesh.omitted,1);
  const z=mesh.faces.filter(f=>f.smooth).flatMap(f=>f.pts.map(p=>p[2]));
  assert.deepEqual([Math.min(...z),Math.max(...z)],[2887,3057]);
});
