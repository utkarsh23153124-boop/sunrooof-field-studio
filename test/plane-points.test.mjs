import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry,wallsFor,exportDxf,measuredHeight} from '../model.js';
import {planeGeometry,gapFromWall,usablePair,planeClosed} from '../plane-points.js';
import {pointTypes,circular,newPlanePoint,planeEntries,validateKitchen,kitchenChecks,kitchenViews,wallFixtures,
  bindPoint,wallFace} from '../kitchen.js';
import {roomFile,openRoomFile,surveyRevision,surveyDrawing,surveyDrawings} from '../handoff.js';
import {roomMesh,renderPreview} from '../room-preview.js';
import {planeLesson} from '../measurement-lessons.js';

const details={type:'survey',site:'Kitchen',purpose:'both',slab:3000};
const steps=rectangleWalls(4000,3500),walls=wallsFor(steps);
const drain={id:1,type:'drain',label:'Drain',surface:'floor',gap:1200,offset:800,first:0,second:3,diameter:100};
const socket={id:2,type:'socket16',label:'Socket',surface:'ceiling',gap:650,offset:1250,first:0,second:1,width:260,height:130};
const floor=newPlanePoint(drain,walls,details),ceiling=newPlanePoint(socket,walls,details);
const both={...details,ept:[floor,ceiling]};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const lengths=scene=>scene.eptDimensions.map(({a,b})=>Math.hypot(a.x-b.x,a.y-b.y));

test('two nearest edges, rather than centre offsets, determine a circle or a box',()=>{
  const [a,b]=planeEntries(walls,both);
  assert.deepEqual(a.center,{x:850,y:1250});
  assert.deepEqual(b.center,{x:2620,y:715});
  assert.deepEqual(b.shape.points,[{x:2490,y:650},{x:2750,y:650},{x:2750,y:780},{x:2490,y:780}]);
  assert.deepEqual(a.readings.map(e=>[e.start.x,e.start.y,e.end.x,e.end.y]),[[850,0,850,1200],[0,1250,800,1250]]);
  assert.equal(gapFromWall(a,walls[1],1),3100);
  assert.equal(gapFromWall(b,walls[2],1),2720);
  assert.ok(!usablePair(walls[1],walls[3]));
});

test('all point types work on either plane for both windings, four bearings and three ceiling datums',()=>{
  let count=0;
  for(const ref of ['slab','ceiling','shed'])for(const rev of [true,false])for(const bearing of [0,37,90,193]){
    const d={...details,...measuredHeight(ref,3000)};
    const ws=wallsFor(steps.map((s,i)=>({...s,angle:((rev?[180,90,0,270][i]:s.angle)+bearing)%360})));
    for(const type of Object.keys(pointTypes))for(const surface of ['floor','ceiling'])for(const first of [0,1,2,3]){
      const second=(first+1)%4;
      const p=newPlanePoint({...circular(type)?drain:socket,first,second,type,surface,gap:203.25,offset:136.75},ws,d);
      const f=planeGeometry(p,ws,d);
      near(gapFromWall(f,ws[first],p.winding),203.25);
      near(gapFromWall(f,ws[second],p.winding),136.75);
      near(Math.hypot(f.readings[0].end.x-f.readings[0].start.x,f.readings[0].end.y-f.readings[0].start.y),203.25);
      if(surface==='ceiling')assert.equal(p.ref,ref);
      count++;
    }
  }
  assert.equal(count,2304);
});

test('oblique pairs use perpendicular gaps to the circle or nearest box corner',()=>{
  const ws=wallsFor([{length:4000,angle:0},{length:Math.hypot(1000,3000),angle:Math.atan2(3000,-1000)*180/Math.PI},
    {length:3000,angle:180},{length:3000,angle:270}].map(w=>({...w,rise:0})));
  for(const raw of [drain,socket]){
    const p=newPlanePoint({...raw,first:0,second:1,gap:1000,offset:255},ws,details);
    const g=planeGeometry(p,ws,details),n=Math.sqrt(10);
    const dist=q=>(12000-3*q.x-q.y)/n;
    near(dist(g.readings[1].start),0);
    near(dist(g.readings[1].end),255);
    near(g.round?dist(g.center)-50:Math.min(...g.shape.points.map(dist)),255);
  }
});

test('rejects missing sizes, bad references, open boundaries, overflow and incomplete measurements',()=>{
  for(const patch of [{gap:null},{gap:-1},{offset:NaN},{offset:undefined},{diameter:0},{diameter:Infinity},
    {first:3},{first:1},{first:-1},{second:23},{surface:'roof'},{gap:3400.01},{offset:3900.01}])
    assert.throws(()=>newPlanePoint({...drain,...patch},walls,details));
  for(const k of ['width','height','gap','offset'])assert.throws(()=>newPlanePoint({...socket,[k]:undefined},walls,details));
  assert.throws(()=>newPlanePoint(socket,walls.slice(0,-1),details),/Close the room/);
  assert.throws(()=>newPlanePoint(socket,walls,{}),/room height/);
  const rounded=wallsFor(rectangleWalls(4000,3500,[400,0,0,0]));
  assert.throws(()=>newPlanePoint({...drain,second:rounded.find(w=>w.rise).index},rounded,details),/straight walls/);
  assert.ok(planeClosed(rounded));
});

test('a tape cannot go through empty space in a concave room or use a wall extension',()=>{
  const ws=wallsFor([[4000,0],[3500,90],[1000,180],[2600,270],[2000,180],[2600,90],[1000,180],[3500,270]]
    .map(([length,angle])=>({length,angle,rise:0})));
  assert.throws(()=>newPlanePoint({...drain,second:7,offset:1520},ws,details),/outside/);
  assert.throws(()=>newPlanePoint({...drain,second:7,offset:3200},ws,details),/faces the point/);
  assert.throws(()=>newPlanePoint({...drain,first:2,second:7,offset:200},ws,details),/faces the point/);
  assert.doesNotThrow(()=>newPlanePoint({...drain,second:7,offset:200},ws,details));
});

test('same position on different planes is allowed, same plane duplicate rejected even from other walls',()=>{
  const same={...drain,id:4,second:1,offset:3100};
  assert.throws(()=>newPlanePoint(same,walls,both),/already exists/);
  assert.doesNotThrow(()=>newPlanePoint({...same,surface:'ceiling'},walls,both));
  assert.doesNotThrow(()=>newPlanePoint({...same,id:1},walls,both));
  const touch=newPlanePoint({...drain,gap:0,offset:0},walls,details);
  const cad=surveyDrawing(geometry(steps,[],3000),[],{...details,ept:[touch]},'floor');
  assert.deepEqual(lengths(cad),[100]);
  assert.match(exportDxf(cad),/W1 0 mm \/ W4 0 mm/);
});

test('height or wall changes cause targeted review and suppress stale geometry, even on reload',()=>{
  const changed={...both,slab:3500};
  assert.deepEqual(kitchenChecks(walls,[],changed).map(e=>e.point),[2]);
  assert.deepEqual(wallFixtures(walls,[],changed).map(f=>f.code),['F-DR-1']);
  const cad=exportDxf(surveyDrawing(geometry(steps,[],3500),[],changed,'ceiling'));
  assert.match(cad,/CHECK \/ Ceiling/);
  assert.doesNotMatch(cad,/Field_EPT_Ceiling/);
  assert.ok(kitchenChecks(wallsFor(rectangleWalls(5000,3500)),[],both).every(e=>e.blocking));
  assert.notEqual(surveyRevision(walls,[],both),surveyRevision(walls,[],{...both,ept:[ceiling]}));
  assert.equal(kitchenChecks(walls,[],both).length,0);
});

test('v14 backup, old wall format and malformed data',()=>{
  const str=roomFile('Kitchen',[both,...steps]);
  assert.equal(JSON.parse(str).version,14);
  assert.deepEqual(openRoomFile(str).actions[0].ept,both.ept);
  for(const patch of [{refs:null},{refs:[[0,0,0,0]]},{surface:'other'},{wall:0},{first:'1'},{second:0},{level:null},{ref:'roof'}])
    assert.throws(()=>validateKitchen({ept:[{...ceiling,...patch}]}));
  assert.throws(()=>openRoomFile(str.replace('"first": 0','"first": 3')));
  assert.equal(JSON.parse(roomFile('Kitchen',[details,...steps])).version,13);
});

test('CAD isolates each plane from wall elevations, keeps main plan tags and exact native dimensions',()=>{
  const sw=bindPoint({id:3,type:'switch',label:'Switch board',side:'right',vertical:'floor',gap:200,offset:1300,width:120,height:100},wallFace(walls,0,[],details));
  const d={...both,ept:[...both.ept,sw]};
  assert.deepEqual(surveyDrawings(walls,[],d).map(v=>v.id),['plan','floor','ceiling','ept-0']);
  assert.equal(kitchenViews(walls,[],both).length,0);
  const scene=id=>surveyDrawing(geometry(steps,[],3000),[],d,id);
  const f=scene('floor'),c=scene('ceiling');
  assert.deepEqual(lengths(f),[1200,800,100]);assert.deepEqual(lengths(c),[650,1250,260,130]);
  assert.doesNotMatch(exportDxf(f),/C-S16|SW-3/);
  assert.doesNotMatch(exportDxf(c),/F-DR|SW-3/);
  assert.doesNotMatch(exportDxf(scene('ept-0')),/F-DR|C-S16/);
  for(const mode of ['all','plan']){
    const cad=exportDxf(scene(mode));
    for(const key of ['Field_EPT_Floor','Field_EPT_Ceiling','F-DR-1','C-S16-2','SW-3'])assert.ok(cad.includes(key));
  }
  assert.throws(()=>surveyDrawing(geometry(steps,[],3000),[],details,'floor'),/changed/);
});

test('3D cutaway shows the correct surface and no extra pipe or obstruction',()=>{
  const plan=geometry(steps,[],3000);
  plan.fixtures=wallFixtures(walls,[],both);
  const mesh=roomMesh(plan,[],3000);
  assert.equal(mesh.planeMarks.length,2);
  assert.ok(mesh.planeMarks[0].pts.every(q=>q[2]===0));
  assert.ok(mesh.planeMarks[1].pts.every(q=>q[2]===3000));
  const svg={setAttribute(){}};
  renderPreview(svg,mesh,0,1.4);assert.match(svg.innerHTML,/#235f79/);assert.doesNotMatch(svg.innerHTML,/#bb681e/);
  renderPreview(svg,mesh,0,-1.4);assert.match(svg.innerHTML,/#bb681e/);assert.doesNotMatch(svg.innerHTML,/#235f79/);
  assert.ok(!plan.paths.some(p=>p.feature));
});

test('guide follows the selected reference and uses real tape directions',()=>{
  const state={first:0,second:3,angleA:0,angleB:270,wind:1,surface:'floor',round:'true'};
  const a=planeLesson('kGap',state),b=planeLesson('kOffset',state);
  assert.match(a.en,/W1/);assert.match(b.hi,/W4/);assert.notEqual(a.graphic,b.graphic);
  const box={...state,round:'false',first:2,angleA:180};
  const width=planeLesson('kWidth',box),depth=planeLesson('kHeight',box);
  assert.equal(depth.topic,'depth');assert.match(width.en,/W3/);assert.match(depth.hi,/W3/);
  assert.notEqual(width.graphic,depth.graphic);
});
