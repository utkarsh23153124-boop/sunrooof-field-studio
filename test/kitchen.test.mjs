import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry,wallsFor,exportDxf} from '../model.js';
import {roomFile,openRoomFile,surveyRevision,reviewRoom} from '../handoff.js';
import {straightJoin} from '../openings.js';
import {pointLesson} from '../measurement-lessons.js';
import {roomMesh,renderPreview} from '../room-preview.js';
import {nextPointId,oppositeGap,wallFixtures,wallFace,pointBounds,pointIssue,pointPosition,bindPoint,validateKitchen,kitchenChecks,appendKitchenFronts,pointTypes,circular} from '../kitchen.js';

const steps=rectangleWalls(4000,3500);
const walls=wallsFor(steps);
const details={type:'survey',purpose:'kitchen',slab:3000,site:'Lab'};
const face=wallFace(walls,0,[],details);
const water={id:1,type:'water',label:'Water inlet',side:'right',vertical:'floor',gap:200,offset:600,diameter:100};
const sw={id:2,type:'switch',label:'Switch board',side:'left',vertical:'top',gap:120,offset:1000,width:190,height:90};
const p=bindPoint(water,face),box=bindPoint(sw,face);
const d={...details,ept:[p,box]};
const door={kind:'Door',type:'feature',wall:0,span:900,run:1000,height:2100,destination:'Balcony'};

test('nearest edges determine the circle and the rectangular board',()=>{
  assert.deepEqual(pointBounds(p,4000,3000),{left:3700,bottom:600,width:100,height:100});
  assert.deepEqual(pointBounds(box,4000,3000),{left:120,bottom:1910,width:190,height:90});
  assert.deepEqual(pointPosition(p,face,walls[0]),{x:3750,y:0});
  assert.deepEqual(pointBounds({...p,side:'left',gap:3700,vertical:'top',offset:2300},4000,3000),pointBounds(p,4000,3000));
});
test('all plumbing and service types use their required size fields',()=>{
  for(const type of Object.keys(pointTypes)){
    const point={...(circular(type)?water:sw),type};
    assert.ok(bindPoint(point,face));
    for(const key of ['gap','offset',...circular(type)?['diameter']:['height','width']]){
      for(const v of [null,undefined,-1,NaN,Infinity,'12'])assert.throws(()=>bindPoint({...point,[key]:v},face));
    }
  }
  assert.throws(()=>bindPoint({...water,width:100},face));
  assert.doesNotThrow(()=>bindPoint({...water,gap:0,offset:0},face));
  assert.doesNotThrow(()=>bindPoint({...water,gap:3900,offset:2900},face));
  assert.throws(()=>bindPoint({...water,gap:3901},face),/exceeds/);
  assert.throws(()=>bindPoint({...water,offset:2901},face),/exceeds/);
});
test('left and right follow the inside wall even when surveyed in reverse',()=>{
  const reverse=wallsFor(steps.map((w,i)=>({...w,angle:[180,90,0,270][i]})));
  const flipped=wallFace(reverse,0,[],details);
  assert.equal(flipped.left,'W2');assert.equal(flipped.right,'W4');
  assert.equal(face.left,'W4');assert.equal(face.right,'W2');
  assert.deepEqual(pointPosition(bindPoint(water,flipped),flipped,reverse[0]),{x:-250,y:0});
  assert.match(pointIssue(p,flipped),/changed/);
});
test('changed faces, removed walls and newly conflicting openings require review',()=>{
  assert.equal(pointIssue(p,face),undefined);
  assert.ok(pointIssue(p,null));
  assert.ok(pointIssue(box,{...face,wallHeight:3200}));
  assert.ok(pointIssue(p,{...face,wallLength:4100}));
  const changed=[{...door,run:3100}];
  assert.ok(reviewRoom(walls,changed,d).some(i=>i.target==='ept'&&i.blocking));
  assert.ok(kitchenChecks(walls,[],details).length===0);
  assert.equal(wallFace([{...walls[0],rise:5}],0,[],details),null);
  assert.equal(straightJoin([d,...steps],walls),undefined);
});
test('circle tangent to an opening fits but real penetration does not',()=>{
  const f=wallFace(walls,0,[door],details);
  assert.doesNotThrow(()=>bindPoint({...water,side:'left',gap:1900},f));
  assert.throws(()=>bindPoint({...water,side:'left',gap:1899},f),/overlaps/);
  assert.throws(()=>bindPoint({...sw,gap:1100},f),/overlaps/);
});
test('wall contacts show window sill, beam underside and column extent',()=>{
  const window={...door,kind:'Window',sill:950,height:1200};
  const beam={kind:'Beam',wall:0,run:0,span:4000,width:300,gap:0,side:1,drop:400};
  const column={kind:'Column',wall:0,run:0,span:400,width:450,gap:0,side:1,height:3000};
  const f=wallFace(walls,0,[window,beam,column,{...column,gap:800}],details);
  assert.deepEqual(f.shapes.map(s=>[s.kind,s.bottom,s.height]),[['Window',950,1200],['Beam',2600,400],['Column',0,3000]]);
  assert.equal(wallFace(walls,1,[beam],details).shapes[0].width,300);
});
test('door names are checked for kitchen surveys with multiple doors only',()=>{
  const pair=[door,{...door,wall:2,destination:' balcony '}];
  assert.equal(kitchenChecks(walls,pair,{}).length,0);
  assert.equal(kitchenChecks(walls,pair,d).filter(i=>i.target==='destination').length,2);
  assert.equal(kitchenChecks(walls,[{...door,destination:''}],d).length,0);
  pair[1].destination='Living room';
  assert.deepEqual(kitchenChecks(walls,pair,d),[]);
});
test('room backup keeps annotations, rejects malformed entries and changes sign-off',()=>{
  const json=roomFile('Kitchen',[d,...steps]);
  assert.equal(JSON.parse(json).version,13);
  assert.deepEqual(openRoomFile(json).actions[0].ept,d.ept);
  assert.notEqual(surveyRevision(walls,[],d),surveyRevision(walls,[],details));
  assert.throws(()=>validateKitchen({...d,ept:[p,p]}));
  assert.throws(()=>openRoomFile(json.replace('"diameter": 100','"diameter": 0')));
  assert.throws(()=>validateKitchen({...d,purpose:'unknown'}));
});
test('same DXF contains plan, box, door destination and a true 1:1 elevation circle',()=>{
  const scene=geometry(steps,[door],3000);
  const n=scene.paths.length;
  appendKitchenFronts(scene,walls,[door],d);
  const extra=scene.paths.slice(n),circle=extra.find(o=>o.center);
  assert.equal(circle.radius,50);
  assert.equal(circle.center.x-extra[0].points[0].x,3750);
  assert.equal(circle.center.y-extra[0].points[0].y,2350);
  const cad=exportDxf(scene);
  for(const token of ['CIRCLE','Field_Elevation','W1 / EPT','WI-1','SW-2','Balcony','right 200 mm','floor 600 mm'])assert.ok(cad.includes(token),token);
  assert.equal(scene.walls.length,4);
});


test('incomplete and invalid gaps do not invent a measurement on the other side',()=>{
  for(const pair of [[NaN,100],[200,NaN],[200,0],[-1,200],[1400,200]])assert.equal(oppositeGap(1524,...pair),null);
  assert.equal(oppositeGap(1524,1324,200),0);
  assert.equal(oppositeGap(1524,1200,200),124);
  assert.equal(oppositeGap(6000,2300,200),3500);
});
for(const type of Object.keys(pointTypes))test(type+' · all four edge references agree with 3D and the guide',()=>{
  const round=circular(type);
  for(const side of ['left','right'])for(const vertical of ['floor','top']){
    const base=round?water:sw;
    const value=bindPoint({...base,type,side,vertical},face);
    const [f]=wallFixtures(walls,[],{...details,ept:[value]});
    assert.equal(f.round,round);
    assert.equal(f.run,side==='left'?value.gap+f.width/2:4000-value.gap-f.width/2);
    assert.equal(f.bottom,vertical==='floor'?value.offset:3000-value.offset-f.height);
    for(const [id,ref] of [['kGap',side],['kOffset',vertical],['kWidth',round?'diameter':'width'],...round?[]:[['kHeight','height']]]){
      const lesson=pointLesson(id,side,vertical,round,'ceiling');
      assert.ok(lesson.graphic.includes('data-direction="'+ref+'"'));
      assert.equal(lesson.graphic.includes('<circle cx="90" cy="50"'),round);
      assert.ok(lesson.hi&&lesson.en);
      if(ref==='top')assert.match(lesson.en,/false ceiling/);
    }
  }
});
test('changed wall heights exclude stale top points from 3D',()=>{
  assert.deepEqual(wallFixtures(walls,[],{...d,slab:3200}).map(f=>f.type),['water']);
});


test('guide arrows start on the reference and stop on the exact near edge',()=>{
  for(const round of [true,false]){
    const expected={left:[8,50,round?72:68,50],right:[172,50,round?108:112,50],
      floor:[90,96,90,68],top:[90,4,90,32]};
    for(const [ref,[x,y,u,v]] of Object.entries(expected)){
      const id=['left','right'].includes(ref)?'kGap':'kOffset';
      const {graphic}=pointLesson(id,ref,ref,round,'slab');
      assert.ok(graphic.includes(`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}"`));
    }
  }
});

test('3D fallback shows the inside face only and keeps flush marks on reversed walls',()=>{
  for(const dir of [1,-1]){
    const edges=dir===1?walls:wallsFor(steps.map((w,i)=>({...w,angle:[180,90,0,270][i]})));
    const view=wallFace(edges,0,[],details);
    const fixtures=wallFixtures(edges,[],{...details,ept:[bindPoint(water,view),bindPoint(sw,view)]});
    assert.equal(fixtures[0].run,dir===1?3750:250);
    const mesh=roomMesh({walls:edges,fixtures,paths:[]},[],3000);
    const marks=mesh.faces.find(f=>f.markGroup).markGroup.marks;
    assert.equal(marks[0].pts.length,32);
    assert.equal(marks[1].pts.length,4);
    for(const mark of marks)assert.ok(mark.pts.every(pt=>Math.abs(pt[1])<1e-6));
    const svg={setAttribute(){}};
    renderPreview(svg,mesh,0);
    for(const mark of marks)assert.ok(svg.innerHTML.includes(mark.color));
    renderPreview(svg,mesh,Math.PI);
    for(const mark of marks)assert.ok(!svg.innerHTML.includes(mark.color));
  }
});

test('adding points after a high numbered import preserves existing CAD IDs',()=>{
  assert.equal(nextPointId([]),1);
  assert.equal(nextPointId([{id:3},{id:1}]),4);
  const imported=[{id:1},{id:3},{id:999999}];
  assert.equal(nextPointId(imported),2);
  assert.deepEqual(imported.map(p=>p.id),[1,3,999999]);
});
