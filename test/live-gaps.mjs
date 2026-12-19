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
      expected=[400,2000,0,2000];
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

test('column tape is rechecked against both its rim and its separate reference face',()=>{
  const face={kind:'WallFace',wall:0,uid:'face',ends:[{x:100,y:100},{x:1500,y:100}],span:1400};
  const column={kind:'Column',wall:0,run:500,gap:400,side:1,width:200,span:200,shape:'round',
    tapeReading:{face:'face',wall:null,from:{x:600,y:400},to:{x:600,y:100},mm:300}};
  const notes=objects=>geometry(steps,objects,3000).notes.find(n=>n.feature?.kind==='Column').text;
  assert.match(notes([column,face]),/Recorded tape to separate wall face/);
  for(const objects of [[column],[{...column,gap:600},face],[column,{...face,ends:[{x:100,y:120},{x:1500,y:120}]}]]){
    assert.match(notes(objects),/Recheck tape.*300 mm/);
    assert.ok(reviewRoom(walls,objects,{slab:3000}).some(r=>r.text.includes('edge-to-wall tape')));
  }
});

test('repositioning a door jamb marks the old tape in the exported CAD notes',()=>{
  const door={kind:'Door',wall:0,run:300,span:600,tapeReading:{wall:3,from:{x:300,y:0},to:{x:0,y:0},mm:300}};
  assert.match(exportDxf(geometry(steps,[door],3000)),/Recorded tape to W4/);
  assert.match(exportDxf(geometry(steps,[{...door,run:500}],3000)),/Recheck tape/);
});

test('opening on a recessed wall stops at its own outside face even with another wall beyond it',()=>{
  const corners=[[0,0],[3000,0],[3000,2500],[1800,2500],[1800,1000],[1200,1000],[1200,2500],[0,2500]];
  for(const reversed of [false,true]){
    const ps=reversed?[corners[0],...corners.slice(1).reverse()]:corners;
    const ws=wallsFor(ps.map(([x,y],i)=>{
      const [a,b]=ps[(i+1)%ps.length];
      return {angle:(Math.atan2(b-y,a-x)*180/Math.PI+360)%360,length:Math.hypot(a-x,b-y),rise:0};
    }));
    const host=ws.find(w=>w.start.x===1800&&w.end.x===1800);
    const f={kind:'Window',wall:host.index,run:500,span:500};
    const g=obstacleClearances(ws,[],f).gaps;
    assert.equal(g[0].mm,0);assert.equal(g[0].onWall,true);assert.equal(g[0].wall,host.index);
    assert.equal(g[1].mm,1200);
  }
});
test('open survey face keeps its unmeasured side open and a closed room labels the actual jamb targets',()=>{
  const f={kind:'Door',wall:0,run:400,span:600};
  const open=obstacleClearances(walls.slice(0,2),[],f).gaps;
  assert.equal(open[2].mm,undefined);
  const closed=obstacleClearances(walls,[],f).gaps;
  assert.deepEqual(closed.map(g=>g.wall),[3,1,0,2]);
  assert.deepEqual(closed.map(g=>g.mm),[400,2000,0,2000]);
});
