import test from 'node:test';
import assert from 'node:assert/strict';
import {faceGuides,ductLevel,commonDuctPlane} from '../guides.js';
import {catalogue,gapTypes,roundKinds,obstacleClearances,geometry,wallsFor,addFeature,exportDxf} from '../model.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';

const steps=[[3000,0],[2000,90],[3000,180],[2000,270]].map(([length,angle])=>({type:'wall',length,angle,rise:0}));
const walls=wallsFor(steps);
const box={points:[{x:400,y:300},{x:1000,y:300},{x:1000,y:500},{x:400,y:500}]};
const values=(ws,path)=>faceGuides(ws,path).map(g=>g.mm);
test('edge-to-face distances in drawing axes, including open sides and a step',()=>{
  assert.deepEqual(values(walls,box),[400,2000,300,1500]);
  assert.deepEqual(values(walls.slice(0,2),box),[undefined,2000,300,undefined]);
  const step={index:5,start:{x:1800,y:200},end:{x:1800,y:600},length:400};
  assert.deepEqual(values([...walls,step],box),[400,800,300,1500]);
});
test('curve uses the physical face; round fixture and tilted footprint use their actual cross sections',()=>{
  const c={points:[{x:1400,y:450},{x:1600,y:650}],center:{x:1500,y:550},radius:100};
  assert.deepEqual(values([{...walls[0],rise:150},...walls.slice(1)],c),[1400,1400,300,1350]);
  const diamond={points:[{x:500,y:400},{x:600,y:500},{x:500,y:600},{x:400,y:500}]};
  assert.deepEqual(values(walls,diamond),[400,2400,400,1400]);
});
test('point-only fixture survives handoff, exports a native point and keeps diameter pending',()=>{
  const f={type:'feature',kind:'Fan',pointOnly:true,wall:0,run:500,span:0,width:0,gap:300,side:1,positionSource:'measured offsets'};
  addFeature(walls,[],f);
  assert.deepEqual(openRoomFile(roomFile('Test',[...steps,f])).actions.at(-1),f);
  assert.ok(reviewRoom(walls,[f],{slab:3000}).some(r=>r.text.includes('fixture diameter')));
  assert.match(exportDxf(geometry(steps,[f],3000)),/\nPOINT\n/);
});
test('duct level is from underside, including an independent slab datum',()=>{
  assert.match(ductLevel({kind:'Duct',width:300,drop:585},3600),/635 mm below slab.*2965 mm above floor/);
  assert.match(ductLevel({kind:'Duct',width:300},3600),/pending/);
  assert.match(commonDuctPlane([{drop:500,localSlab:3300},{drop:620}],3600),/2750 mm above floor/);
  assert.match(commonDuctPlane([{drop:300},{drop:400,approximate:true}],3600),/pending/);
});
test('separate wall face stays open on export and curved ceiling keeps its arc in the editable file and DXF',()=>{
  const face={type:'feature',kind:'WallFace',wall:0,ends:[{x:400,y:600},{x:900,y:600}],span:500,positionSource:'measured offsets'};
  const outline=[{x:200,y:400,rise:-100},{x:1200,y:400},{x:1200,y:900},{x:200,y:900}];
  const band={type:'feature',kind:'Ceiling',wall:0,outline,run:200,span:1000,width:600,gap:0,side:1,approximate:true,upperLevel:3600,underside:3200};
  addFeature(walls,[],face);addFeature(walls,[face],band);
  const scene=geometry(steps,[face,band],3600);
  const edge=scene.paths.find(p=>p.layer==='WallFace'),curve=scene.paths.find(p=>p.layer==='Ceiling');
  assert.equal(edge.closed,false);assert.equal(edge.points.length,2);
  assert.equal(curve.bulges[0],-.2);assert.ok(curve.extrema.some(p=>Math.abs(p.y-300)<1e-7));
  assert.match(exportDxf(scene),/\n42\n-0.2\n/);
  assert.deepEqual(openRoomFile(roomFile('Open and curved',[...steps,face,band])).actions.slice(-2),[face,band]);
});

test('every catalogue type gets four boundary readings from its own plan geometry',()=>{
  for(const kind of Object.keys(catalogue)){
    const f={kind,wall:0,run:400,gap:300,span:600,width:200,side:1};
    let expected=[400,2000,300,1500];
    if(kind==='WallFace'){
      f.ends=[{x:400,y:400},{x:1000,y:400}];
      expected=[400,2000,400,1600];
    }else if(gapTypes.has(kind)){
      expected=[400,2000,undefined,2000];
    }else if(roundKinds.has(kind)){
      Object.assign(f,{width:0,span:0,pointOnly:true});
      expected=[400,2600,300,1700];
    }
    const {gaps}=obstacleClearances(walls,[f],{...f},f);
    assert.deepEqual(gaps.map(g=>g.mm),expected,kind);
  }
});

test('a separate wall face limits another object, and a round column uses its true radius',()=>{
  const face={kind:'WallFace',wall:0,ends:[{x:1300,y:100},{x:1300,y:1200}]};
  const column={kind:'Column',wall:0,run:200,gap:300,span:400,width:400,side:1,shape:'round'};
  const {gaps,profile}=obstacleClearances(walls,[face],column);
  assert.equal(profile.radius,200);
  assert.deepEqual(gaps.map(g=>g.mm),[200,700,300,1300]);
});
