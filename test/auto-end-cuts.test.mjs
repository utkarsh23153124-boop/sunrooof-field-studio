import test from 'node:test';
import assert from 'node:assert/strict';
import {beamDragSnap,fitRunFaces,fitBeamToWalls,splitRun,crossingCut,runPiece,footprint,geometry,wallsFor,addFeature,setWallGap,
  outletBox,ductFrame,sprinklerMark,obstacleClearances} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile} from '../handoff.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const steps=rectangleWalls(5000,5000);
steps[2].length=7000;steps[3].derived=true;
const walls=wallsFor(steps);
const raw={type:'feature',kind:'Beam',wall:0,span:5000,run:0,side:1,width:400,gap:500,fitWall:true,followFaces:true,drop:350,clearanceMeasured:true,positionSource:'wall extent'};
for(const kind of ['Beam','FirePipe','ACPipe','Duct','Pipe']){
  test(kind+' grows on the taper, both ends flush, manual lengths stay locked',()=>{
    const f=fitRunFaces(walls,{...raw,kind});
    near(f.span,5280);
    const moved=setWallGap(walls,[f],f,'Top',3500);
    near(moved.span,6480);
    const p=footprint(walls[0],moved);
    near(p[0].x,-1400);near(p[3].x,-1560);near(p[1].x,5000);near(p[2].x,5000);
    const {fit,gaps}=obstacleClearances(walls,[],moved);
    near(fit.outside,0);near(gaps[0].mm,0);near(gaps[1].mm,0);
    assert.deepEqual(openRoomFile(roomFile('Taper',[...steps,moved])).actions.at(-1),moved);
    assert.ok(geometry(steps,[moved],3200).notes.at(-1).text.includes('edges'));
    const fixed=runPiece(walls,moved,1700,4700);
    near(fixed.span,3000);assert.equal(fixed.fitWall,false);
    near(fitBeamToWalls(walls,{...fixed,gap:4400}).span,3000);
    const split=splitRun(walls,moved,2000);
    near(split.pieces[0].span,2000);near(split.pieces[1].span,4480);
    const [a,b]=split.pieces.map(piece=>footprint(walls[0],piece));
    near(a[0].x,p[0].x);near(a[3].x,p[3].x);near(a[1].x,b[0].x);near(a[2].x,b[3].x);
    assert.throws(()=>splitRun(walls,moved,1));
  });
}
const box=wallsFor(rectangleWalls(5000,5000));

// Sloping W4 in the Sunroom recording. W1 and W3 are vertical end stops.
const sunroom=wallsFor([90,0,270,0].map((angle,i)=>({
  angle,length:[5000,8000,6000,0][i],rise:0,derived:i===3
})));
const beam={...raw,wall:1,side:-1,span:8000,width:300,drop:640,gap:2350};
test('Dragging across a sloping wall keeps both ends on the side walls',()=>{
  for(const y of [160,100,-100,-350,-550,-729]){
    const snap=beamDragSnap(sunroom,beam,{x:5000,y},20);
    assert.equal(snap.wall,3);
    const f=fitRunFaces(sunroom,{...beam,...snap},snap.station);
    near(f.span,Math.hypot(8000,1000));
    const [a,b,c,d]=footprint(sunroom[3],f);
    near(a.x,8000);near(d.x,8000);near(b.x,0);near(c.x,0);
    const {gaps,fit}=obstacleClearances(sunroom,[],f);
    assert.equal(fit.outside,0);
    for(const [i,wall] of [0,2].entries()){
      near(gaps[i].mm,0);assert.equal(gaps[i].wall,wall);
    }
    if(y<=-350){
      near(f.gap,0);near(a.y,-1000);near(b.y,0);
      const back=beamDragSnap(sunroom,f,{x:4000,y:4920},20);
      assert.equal(back.wall,1);near(back.gap,0);
      near(fitRunFaces(sunroom,{...f,...back},back.station).span,8000);
    }
  }
});
test('Fixed lengths snap without trimming or projecting through the side walls',()=>{
  for(const span of [8000,4200]){
    const f={...beam,span,fitWall:false};
    const snap=beamDragSnap(sunroom,f,{x:4000,y:-500},16);
    assert.equal(snap.wall,3);near(snap.gap,0);
    const next=addFeature(sunroom,[],{...f,...snap});
    near(next.span,span);assert.equal(next.fitWall,false);
    assert.equal(obstacleClearances(sunroom,[],next).fit.outside,0);
  }
});
test('No automatic turn at end walls, in open rooms, mid-room or with snap disabled',()=>{
  const target={x:4000,y:-350};
  assert.equal(beamDragSnap(sunroom,beam,target,0),null);
  assert.equal(beamDragSnap(sunroom.slice(0,3),beam,target,100),null);
  assert.equal(beamDragSnap(sunroom,beam,{x:7999,y:1250},150),null);
  assert.equal(beamDragSnap(box,raw,{x:100,y:4950},100),null);
  assert.equal(beamDragSnap(sunroom,{...beam,kind:'ACPipe'},target,100),null);
});
test('Trim a crossing and keep anchored fittings without moving or duplicating them',()=>{
  const pipe={...raw,kind:'FirePipe',sprinklers:[700,900].map((station,i)=>({type:'pendent',fromEnd:!!i,station,branch:0,facing:1,offset:0,level:2700,checked:true}))};
  for(const kind of ['Beam','Column','Duct']){
    const other={...raw,kind,wall:1,gap:2100,width:500};
    const {pieces}=crossingCut(box,pipe,other);
    assert.deepEqual(pieces.map(f=>f.span),[2400,2100]);
    pieces.forEach((f,i)=>{
      assert.equal(f.sprinklers.length,1);
      near(sprinklerMark(box,f,f.sprinklers[0]).p.x,[700,4100][i]);
    });
  }
  assert.throws(()=>splitRun(box,pipe,700),/fitting/);
  const duct={...raw,kind:'Duct',outlets:[{face:'bottom',across:null,length:500,depth:350,fromEnd:true,offset:2600,drop:0,checked:true}]};
  assert.throws(()=>splitRun(box,duct,2200),/fitting/);
  const cut=splitRun(box,duct,3000);
  near(outletBox(ductFrame(box,cut.pieces[0]),cut.pieces[0].outlets[0]).points[0].x,1900);
  assert.equal(cut.pieces[1].outlets,undefined);
});
test('Reject bad cut data and out of range distances',()=>{
  for(const mitres of [[1],[null,0],[6000,0]])assert.throws(()=>addFeature(box,[],{...raw,mitres}));
  for(const x of [0,-1,5000,NaN,Infinity])assert.throws(()=>splitRun(box,raw,x));
});

import {reconnectCut,routeChain,rebuildRoutes} from '../model.js';
test('Split a connected AIPL straight leg without moving either bend or a downstream branch',()=>{
  const first={type:'feature',kind:'ACPipe',wall:0,uid:'root',
    route:{start:{x:0,y:1350},angle:0,length:260,width:240,turn:0}};
  const chain=routeChain(first,[{uid:'a',turn:1,corner:true},{uid:'b',turn:0,value:2245},
    {uid:'c',turn:-1,corner:true},{uid:'d',turn:0,value:2665}],box);
  const f=chain[2];
  const branch={...first,uid:'branch',route:{...first.route,parent:'b',station:1400,relativeAngle:-90}};
  const objects=rebuildRoutes([...chain,branch],box);
  const cut=splitRun(box,objects[2],800,960);
  const kept=cut.pieces.map((p,i)=>({...p,uid:i?'new':'b'}));
  const results=reconnectCut(box,objects,cut,kept,null);
  for(const before of objects.filter(o=>o.uid!==f.uid)){
    const after=results.find(o=>o.uid===before.uid);
    before.outline.forEach((p,i)=>{near(after.outline[i].x,p.x);near(after.outline[i].y,p.y);});
  }
  assert.equal(results.at(-1).route.station,440);
  assert.equal(results.at(-1).route.parent,'new');
  assert.throws(()=>reconnectCut(box,objects,cut,[kept[0]],0),/detach/);
  assert.throws(()=>reconnectCut(box,objects,cut,[kept[1]],1),/connected/);
  assert.equal(openRoomFile(roomFile('Bends',[...rectangleWalls(5000,5000),...results])).actions.at(-1).route.station,440);
});
test('Separate wall face is a cut line, not a zero-width obstacle to ignore',()=>{
  const face={type:'feature',kind:'WallFace',wall:0,span:1200,ends:[{x:900,y:0},{x:900,y:1200}]};
  assert.deepEqual(crossingCut(box,raw,face).lengths,[900,4100]);
});
test('Two angled ends and vertical beams use the same cut geometry in either orientation',()=>{
  for(const rotation of [0,90,180,270]){
    const edges=[{angle:0,length:5000},{angle:Math.atan2(5000,1000)*180/Math.PI,length:Math.hypot(5000,1000)},{angle:180,length:7000},{derived:true}];
    const room=wallsFor(edges.map(o=>({...o,type:'wall',angle:(o.angle+rotation)%360,rise:0})));
    const beam=fitRunFaces(room,raw);
    near(beam.span,5280);
    near(beam.mitres[0],-40);near(beam.mitres[1],40);
    const [left,right]=splitRun(room,beam,2400).pieces;
    near(left.span,2400);near(right.span,2880);
    near(obstacleClearances(room,[],left).fit.outside,0);
    near(obstacleClearances(room,[],right).fit.outside,0);
  }
});
test('Duct outlet cannot cross a slanted end even where the centre line fits',()=>{
  const duct=fitRunFaces(walls,{...raw,kind:'Duct'});
  const outlet={face:'a',length:700,depth:150,offset:40,fromEnd:false,checked:true,drop:0};
  assert.throws(()=>addFeature(walls,[],{...duct,outlets:[outlet]}),/angled end/);
  assert.doesNotThrow(()=>addFeature(walls,[],{...duct,outlets:[{...outlet,offset:90}]}));
});

import {placeFixedRun} from '../model.js';
test('An exact measured length may exceed the reference wall inside a wider bay',()=>{
  const fixed={...raw,fitWall:false,gap:3500,span:6000};
  const locked=placeFixedRun(walls,fixed,1800);
  near(locked.span,6000);
  assert.ok(locked.run<0);
  near(obstacleClearances(walls,[],locked).fit.outside,0);
  assert.throws(()=>placeFixedRun(walls,{...fixed,gap:100},1800),/cannot fit/);
  assert.throws(()=>placeFixedRun(box,fixed,2100),/cannot fit/);
  assert.deepEqual(openRoomFile(roomFile('Locked',[...steps,locked])).actions.at(-1),locked);
});
