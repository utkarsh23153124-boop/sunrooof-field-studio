import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor,syncRoomLevels,geometry,exportDxf} from '../model.js';
import {decodeDraft} from '../survey-storage.js';
import {roomFile,openRoomFile} from '../handoff.js';
import {wallFace} from '../kitchen.js';
import {inspectRoom} from '../room-inspect.js';
import {roomMesh} from '../room-preview.js';

const steps=rectangleWalls(4600,3500),walls=wallsFor(steps);
const site={type:'survey',site:'Example',slab:3000};
const base={type:'feature',wall:0,side:1,run:0,gap:0,positionSource:'measured offsets'};
const column=extra=>({...base,kind:'Column',run:1000,span:420,width:640,roomLevel:'full',...extra});
const beam=extra=>({...base,kind:'Beam',span:4600,width:300,drop:450,...extra});
const sync=(objects,details=site)=>syncRoomLevels(walls,objects,details);
const height=actions=>actions.find(f=>f.kind==='Column').height;

test('A full column meets the underside in either order, including after an edit, move or removal',()=>{
  const c=column(),b=beam();
  sync([c]);assert.equal(c.height,3000);
  for(const objects of [[b,c],[c,b]]){
    sync(objects);assert.equal(c.height,2550);
    sync(objects);assert.equal(c.height,2550);
  }
  b.drop=550;sync([c,b]);assert.equal(c.height,2450);
  b.gap=c.width;sync([c,b]);assert.equal(c.height,3000);
  c.gap=1;sync([c,b]);assert.equal(c.height,2450);
  sync([c,b],{slab:3500});assert.equal(c.height,2950);
  sync([c],{slab:3500});assert.equal(c.height,3500);
});

test('Lowest overlapping underside wins across walls and respects direct readings and local slab levels',()=>{
  const c=column(),a=beam({heightReading:{from:'floor',mm:2500}}),
    b=beam({wall:3,span:3500,gap:1200,localSlab:2800,drop:600});
  for(const items of [[c,b,a],[a,b,c]]){
    sync(items);assert.equal(c.height,2200);
  }
  b.gap=1420;sync([a,b,c]);assert.equal(c.height,2500);
  c.localSlab=2350;sync([a,b,c]);assert.equal(c.height,2350);
  delete c.localSlab;sync([c,beam()],{overhead:{ref:'ceiling',mm:2650}});assert.equal(c.height,2650);
  sync([c,a],{overhead:{ref:'ceiling',mm:2650}});assert.equal(c.height,2500);
  sync([c,b],{});assert.equal(c.height,null);
});

test('Round, rotated and custom plans use actual overlap and ignore a tangency or a shared edge',()=>{
  const c=column({shape:'round',width:400,span:400,gap:1000});
  const b=beam({run:1000,span:40,gap:1000,width:40});
  sync([c,b]);assert.equal(c.height,3000);
  b.span=80;sync([c,b]);assert.equal(c.height,3000);
  b.span=81;sync([c,b]);assert.equal(c.height,2550);
  const square=column({run:1000,gap:1000,width:200,span:200});
  const diagonal=beam({rotation:45,span:2500,width:50});
  sync([square,diagonal]);assert.equal(square.height,2550);
  diagonal.gap=450;sync([square,diagonal]);assert.equal(square.height,3000);
  const cutout=column({outline:[{x:0,y:0},{x:1800,y:0},{x:1800,y:200},{x:200,y:200},{x:200,y:1800},{x:0,y:1800}]});
  sync([cutout,b]);assert.equal(cutout.height,3000);
  b.gap=170;sync([cutout,b]);assert.equal(cutout.height,2550);
});

test('Custom heights, unrelated furniture and the saved room during a preview stay independent',()=>{
  const custom=column({roomLevel:undefined,height:1100}),wardrobe=column({kind:'Wardrobe'}),part=column({kind:'Partition'});
  const c=column(),b=beam();
  sync([custom,wardrobe,part,c,b]);
  assert.deepEqual([custom.height,wardrobe.height,part.height,c.height],[1100,3000,3000,2550]);
  const draft={...c,gap:1000};
  syncRoomLevels(walls,[b,c],site,[draft]);assert.equal(draft.height,3000);assert.equal(c.height,2550);
  sync([c,beam({kind:'Duct'})]);assert.equal(c.height,3000);
});

test('Legacy undo snapshots cannot reset a beam cap in the current drawing and CAD, elevation and 3D agree',()=>{
  const actions=[site,...steps,column({height:3000}),beam()];
  const decoded=decodeDraft(JSON.stringify(actions));
  assert.equal(height(decoded.actions),2550);assert.equal(height(decoded.history.at(-1)),3000);
  const objects=openRoomFile(roomFile('Test',actions)).actions.filter(a=>a.type==='feature');
  const scene=geometry(steps,objects,site.slab);
  assert.equal(wallFace(walls,0,objects,site).shapes.find(s=>s.kind==='Column').height,2550);
  assert.match(exportDxf(scene),/HT 2550/);
  assert.equal(inspectRoom(scene,objects,site.slab).items.find(i=>i.kind==='Column').hi,2550);
  const points=roomMesh(scene,objects,site.slab).faces.filter(f=>['#707b77','#424944'].includes(f.color)).flatMap(f=>f.pts);
  assert.equal(Math.max(...points.map(p=>p[2])),2550);
});
