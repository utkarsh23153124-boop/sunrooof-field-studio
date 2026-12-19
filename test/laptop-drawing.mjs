import test from 'node:test';
import assert from 'node:assert/strict';
import {wallDirection,geometry} from '../model.js';

test('nearly-square wall strokes snap across zero and tilted strokes retain their heading',()=>{
  for(const [dx,dy,angle] of [[200,5,0],[200,-5,0],[-6,200,90],[-180,9,180],[3,-160,270]]){
    assert.deepEqual(wallDirection(dx,dy),{angle,snapped:true});
  }
  const tilted=wallDirection(100,-60);
  assert.equal(tilted.snapped,false);
  assert.ok(Math.abs(tilted.angle-329.036243)<.00001);
  assert.deepEqual(wallDirection(100,-60,true),{angle:0,snapped:true});
});

test('wall portions either side of a door point back to the same editable wall',()=>{
  const scene=geometry([{type:'wall',angle:0,rise:0,length:3000}],
    [{type:'feature',kind:'Door',wall:0,span:800,run:400}],null);
  assert.deepEqual(scene.paths.map(p=>p.wallIndex),[0,0]);
  assert.equal(scene.notes.find(n=>!n.feature).wallIndex,0);
});

import {beamSpan,savedBeamAxis,wallsFor} from '../model.js';

function boundary(points){
  return wallsFor(points.map(([x,y],i)=>{
    const [ex,ey]=points[(i+1)%points.length];
    return {length:Math.hypot(ex-x,ey-y),angle:(Math.atan2(ey-y,ex-x)*180/Math.PI+360)%360,rise:0};
  }));
}

test('wall-to-wall beam spans the opposite faces of the local bay, including DOMPoint-like input',()=>{
  const walls=boundary([[0,0],[3150,0],[3150,855],[3905,855],[3905,8458],[0,8458]]);
  const p=Object.create({get x(){return 1200;},get y(){return 297.5;}});
  assert.deepEqual(beamSpan(walls,p,595).walls,[5,1]);
  assert.equal(beamSpan(walls,{x:2100,y:4100},300).b.x,3905);
  assert.equal(beamSpan(walls,{x:3815,y:2000},180,true).a.y,855);
  assert.throws(()=>beamSpan(walls,{x:200,y:840},240),/step/);
  assert.throws(()=>beamSpan(walls.slice(0,3),p,595),/Close/);
});
test('span rejects an exterior gap, a narrow intermediate notch and sloping end cuts',()=>{
  const u=boundary([[0,0],[800,0],[800,800],[500,800],[500,200],[300,200],[300,800],[0,800]]);
  assert.throws(()=>beamSpan(u,{x:400,y:500},30),/inside/);
  const notch=boundary([[0,0],[500,0],[500,120],[450,120],[450,125],[500,125],[500,500],[0,500]]);
  assert.throws(()=>beamSpan(notch,{x:200,y:150},100),/step/);
  const tilted=boundary([[0,0],[800,0],[850,800],[0,800]]);
  assert.throws(()=>beamSpan(tilted,{x:300,y:400},40),/tilted/);
});

test('reopened beams offer gap editing only for a full measured span on its original axis',()=>{
  const walls=boundary([[0,0],[5000,0],[5000,4000],[0,4000]]);
  const axis=(points)=>savedBeamAxis(walls,{
    kind:'Beam',freeRun:true,wall:0,outline:points.map(([x,y])=>({x,y}))
  });
  assert.equal(axis([[0,900],[5000,900],[5000,1100],[0,1100]]),'x');
  assert.equal(axis([[5000,1100],[0,1100],[0,900],[5000,900]]),'x');
  assert.equal(axis([[1200,0],[1200,4000],[1000,4000],[1000,0]]),'y');
  assert.equal(axis([[100,900],[5000,900],[5000,1100],[100,1100]]),null);
  assert.equal(axis([[0,700],[5000,900],[5000,1100],[0,900]]),null);
});
