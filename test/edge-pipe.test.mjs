import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {sprinklerMark,pipeByEdge,edgePipeSize,wallsFor,footprint,along,addFeature,obstacleClearances,geometry,exportDxf,sizeText} from '../model.js';
import {placementIssues,measuredFrame} from '../placement.js';
import {roomFile,openRoomFile} from '../handoff.js';

const steps=rectangleWalls(6200,5000),walls=wallsFor(steps);
const a={x:0,y:1200},b={x:6200,y:3500},faces=[walls[3],walls[1]];
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const pipe=(shape,kind='Pipe')=>({type:'feature',kind,positionSource:'measured offsets',heightReading:{from:'floor',mm:2600},...shape});
test('a sloping pipe keeps the measured edge and actual diameter across both wall cuts',()=>{
  for(const side of [1,-1])for(const host of walls){
    const f=pipe(pipeByEdge(walls,host,a,b,150,side,faces));
    addFeature(walls,[],f);
    const [p,q,r,s]=footprint(host,f);
    approx(p.x,0);approx(p.y,1200);approx(q.x,6200);approx(q.y,3500);
    approx(s.x,0);approx(r.x,6200);
    approx(s.y,1200+side*150*Math.hypot(6200,2300)/6200);
    const size=edgePipeSize(f);
    approx(size.diameter,150);approx(size.length,Math.hypot(6200,2300));
    assert.equal(size.side,side);
    assert.ok(!obstacleClearances(walls,[],f).fit.outside);
    assert.match(sizeText(f),/Ø 150 mm/);
  }
});
test('reversing a drag preserves the footprint including angled wall cuts',()=>{
  const tilted=wallsFor([...steps.slice(0,2),{...steps[2],length:7200},{derived:true}]);
  const left=tilted[3],right=tilted[1],p=along(left,1600),q=along(right,1000);
  const f=pipeByEdge(tilted,left,p,q,85,1,[left,right]);
  const g=pipeByEdge(tilted,right,q,p,85,-1,[right,left]);
  const pts=footprint(left,f),reverse=footprint(right,g);
  for(const [i,j] of [1,0,3,2].entries()){
    approx(pts[i].x,reverse[j].x);approx(pts[i].y,reverse[j].y);
  }
  approx(edgePipeSize(f).diameter,85);
});
test('adjacent walls, one wall and two free ends use the same edge calculation',()=>{
  const q={x:2000,y:0};
  const shape=pipeByEdge(walls,walls[0],a,q,120,1,[faces[0],walls[0]]);
  approx(shape.outline[2].y,0);approx(shape.outline[3].x,0);
  approx(edgePipeSize(shape).diameter,120);
  for(const start of [a,{x:900,y:1100}]){
    const end={x:3000,y:2800};
    const f=pipeByEdge(walls,walls[0],start,end,300,1,start===a?[walls[3]]:[]);
    approx(edgePipeSize(f).diameter,300);
    approx(Math.hypot(f.outline[1].x-f.outline[2].x,f.outline[1].y-f.outline[2].y),300);
  }
});
test('coincident points, corners, bad readings and pipes outside the room are rejected',()=>{
  const make=(p,q,d)=>pipeByEdge(walls,walls[0],p,q,d,1);
  assert.throws(()=>make(a,a,150));
  assert.throws(()=>make(a,b,0));
  assert.throws(()=>make(a,b,NaN));
  assert.throws(()=>make(a,b,150),/outside/);
  assert.throws(()=>pipeByEdge(walls,walls[0],a,{x:6200,y:4999},150,1,faces),/corner/);
  const f=pipe(pipeByEdge(walls,walls[0],a,b,150,1,faces));
  f.outline[2].y+=1;assert.throws(()=>addFeature(walls,[],f),/sides/);
});
test('room backup and DXF retain diameter, sloped length and floor height',()=>{
  for(const kind of ['Pipe','FirePipe','ACPipe','WaterPipe','PlumbingPipe','Conduit']){
    const f=pipe(pipeByEdge(walls,walls[3],a,b,150,1,faces),kind);
    const data=openRoomFile(roomFile('Sloped run',[{type:'survey',site:'Demo',slab:3180},...steps,f]));
    const restored=data.actions.at(-1);
    assert.deepEqual(restored,f);
    const dxf=exportDxf(geometry(steps,[restored],3180));
    assert.match(dxf,/DIA 150 +CL 6612\.8/);
    assert.match(dxf,/DROP 580/);
  }
});
test('diagonal fire pipe positions a hanging head along the centre between wall cuts',()=>{
  for(const side of [-1,1]){
    const f=pipe(pipeByEdge(walls,walls[3],a,b,150,side,faces),'FirePipe');
    const head={type:'pendent',level:2400,branch:0,offset:0,facing:1,checked:true,station:Math.hypot(6200,2300)/2,fromEnd:false};
    f.sprinklers=[head];
    addFeature(walls,[],f);
    const {p}=sprinklerMark(walls,f,head);
    approx(p.x,3100);approx(p.y,2350+side*75*Math.hypot(6200,2300)/6200);
  }
});
test('SUNROOOF checks the angled strip, allowing clear space within its bounding box',()=>{
  const f=pipe(pipeByEdge(walls,walls[3],a,b,150,1,faces));
  const frame=measuredFrame(steps,[f],{type:'survey',site:'Demo',slab:3180});
  const params={obstacleGap:152.4,wallGap:152.4,portionGap:152.4};
  assert.match(placementIssues(frame,[{code:'test',x:2000,y:1700,w:1200,h:1200}],params).join(),/Pipe/);
  assert.deepEqual(placementIssues(frame,[{code:'test',x:400,y:2750,w:850,h:700}],params),[]);
});
