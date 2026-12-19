import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls,boundaryFit,containsPoint} from '../curves.js';
import {wallsFor,obstacleClearances,setWallGap} from '../model.js';
import {reviewRoom,openRoomFile,roomFile} from '../handoff.js';
import {measuredFrame,compareApproved,placementIssues,zoneChecks,findOptions} from '../placement.js';

const steps=rectangleWalls(4000,4000),walls=wallsFor(steps);
const details={type:'survey',site:'Test',slab:3000};
const column={type:'feature',kind:'Column',wall:0,span:400,width:400,run:500,gap:3800,height:3000,positionSource:'measured offsets',side:1};
const rules={wallGap:152.4,obstacleGap:152.4,portionGap:304.8,wardrobeGap:152.4};
const unit={code:'test',x:200,y:200,w:1000,h:1000,finish:'paint'};
const polygon=points=>points.map(([x,y],i)=>{
  const [a,b]=points[(i+1)%points.length];
  return {type:'wall',length:Math.hypot(a-x,b-y),angle:Math.atan2(b-y,a-x)*180/Math.PI,rise:0};
});
test('a column crossing a wall gets a signed, correctable guide and a blocking review',()=>{
  const {fit,gaps}=obstacleClearances(walls,[],column);
  assert.equal(fit.outside,200);assert.equal(gaps[3].mm,-200);assert.equal(gaps[0].wall,3);
  assert.equal(setWallGap(walls,[],column,'Bottom',0).gap,3600);
  assert.ok(reviewRoom(walls,[column],details).some(i=>i.blocking&&/200 mm outside W3/.test(i.text)));
  assert.deepEqual(reviewRoom(walls,[{...column,gap:3600}],details),[]);
});
test('a reentrant wall can cross the middle even with all corners inside',()=>{
  const steps=polygon([[0,0],[4000,0],[4000,4000],[2200,4000],[2200,2000],[1800,2000],[1800,4000],[0,4000]]);
  const frame=measuredFrame(steps,[],details);
  assert.ok(placementIssues(frame,[{...unit,x:1400,y:2500}],rules).length);
  assert.deepEqual(placementIssues(frame,[unit],rules),[]);
});
test('nearest distance can be less than the midpoint guides at a tilted wall',()=>{
  const w=wallsFor(polygon([[0,0],[4000,0],[3500,4000],[0,4000]]));
  const {fit,gaps}=obstacleClearances(w,[],{...column,run:3000,gap:1000});
  assert.ok(fit.mm>0&&fit.mm<gaps[1].mm);assert.equal(fit.wall,1);
});
test('round and straight footprints account for a curved corner',()=>{
  const edges=wallsFor(rectangleWalls(4000,4000,[0,1000,0,0]));
  assert.equal(containsPoint(edges,{x:3990,y:10}),false);
  assert.equal(containsPoint(edges,{x:3000,y:10}),true);
  assert.ok(boundaryFit(edges,{center:{x:3700,y:300},radius:100,points:[]}).outside);
  assert.equal(boundaryFit(edges,{center:{x:3000,y:1000},radius:100,points:[]}).mm,900);
});
test('impossible slab, floor, beam and sill references block price eligibility',()=>{
  const duct={...column,kind:'Duct',height:null,gap:20,depth:200};
  const beam={...duct,uid:'beam',kind:'Beam',drop:400};
  for(const object of [{...duct,drop:3200},{...duct,heightReading:{from:'floor',mm:2900}},
    {...duct,heightReading:{from:'beam',beam:'beam',mm:2550}},
    {...duct,drop:2600,localSlab:2500},{...duct,kind:'Window',height:2600,sill:500}]){
    assert.ok(reviewRoom(walls,[beam,object],details).some(x=>x.blocking));
  }
  assert.equal(measuredFrame(steps,[{...duct,drop:400}],details).top,2550);
});
test('legacy notes survive a second transfer alongside current notes',()=>{
  const saved=openRoomFile(roomFile('Site',[{...details,notes:'new',surveyNotes:'old'},...steps]));
  assert.equal(saved.actions[0].notes,'new\nold');
  assert.deepEqual(openRoomFile(roomFile('Site',saved.actions)),saved);
});
test('bow-tie import stays editable but cannot pass review or become a layout',()=>{
  const crossed=polygon([[0,0],[3000,3000],[0,3000],[3000,0]]);
  const saved=openRoomFile(roomFile('Site',crossed));
  assert.ok(reviewRoom(wallsFor(saved.actions),[],details).some(i=>i.blocking&&/cross/.test(i.text)));
  assert.throws(()=>measuredFrame(saved.actions,[],details),/cross/);
});
test('a full ceiling requires classification, explicit keep-outs remain obstacles',()=>{
  const ceiling={...column,kind:'Ceiling',span:4000,width:4000,gap:0,run:0,underside:2650};
  const frame=measuredFrame(steps,[ceiling],details);
  assert.equal(frame.obstacles.length,0);assert.equal(zoneChecks(frame,[unit]).length,1);
  const exclude=measuredFrame(steps,[{...ceiling,ceilingRole:'exclude'}],details);
  assert.ok(placementIssues(exclude,[unit],rules).length);
  const level=measuredFrame(steps,[{...ceiling,ceilingRole:'level'}],details);
  assert.deepEqual(zoneChecks(level,[unit]),[]);
});
test('a translated approved group preserves product geometry and source on rotated walls',()=>{
  const frame=measuredFrame(steps.map(w=>({...w,angle:w.angle+37})),[],details,0);
  const a={...unit,x:50},b={...unit,x:1450};
  const result=compareApproved(frame,{units:[a,b]},{along:0,inset:0},rules);
  assert.ok(result.conflicts.length);assert.deepEqual(placementIssues(frame,result.units,rules),[]);
  assert.equal(result.units[1].x-result.units[0].x,1400);assert.equal(a.x,50);
  assert.equal(result.units[0].finish,'paint');assert.equal(result.units[0].w,1000);
  assert.ok(Math.abs(frame.room.L-4000)<1e-6);
});
test('an L-shaped duct reserves only its actual shape and the configured gap',()=>{
  const outline=[[0,0],[3000,0],[3000,3000],[2600,3000],[2600,400],[0,400]].map(([x,y])=>({x,y}));
  const frame=measuredFrame(steps,[{...column,kind:'Duct',drop:500,outline}],details);
  assert.deepEqual(placementIssues(frame,[{...unit,y:800}],rules),[]);
  assert.ok(placementIssues(frame,[{...unit,y:500}],rules).length);
  const options=findOptions(frame,{designs:[{code:'test',sizes:[unit],colours:[{code:'paint'}]}]},null,
    {params:()=>rules,plan:()=>({options:[]}),outerOf:()=>({colsSide:1000,rowsSide:1000})});
  assert.equal(options.length,1);
  assert.deepEqual(placementIssues(frame,options[0].units,rules),[]);
});

test('rechecking a changed wall invalidates curve and crossing confirmations',async()=>{
  const {boundaryKey,crossingKey}=await import('../handoff.js');
  const curved=wallsFor(rectangleWalls(4000,4000,[0,150,0,0]));
  const checked={...details,curveCheck:boundaryKey(curved)};
  assert.deepEqual(reviewRoom(curved,[],checked),[]);
  assert.ok(reviewRoom(wallsFor(rectangleWalls(4000,4000,[0,160,0,0])),[],checked).length);
  const f={...column,crossing:{key:crossingKey(walls,column),reason:'Shared with lobby'}};
  const saved=reviewRoom(walls,[f],details);
  assert.ok(saved[0].recorded&&!saved[0].blocking);
  assert.ok(reviewRoom(walls,[{...f,gap:3900}],details)[0].blocking);
});
test('reversing the measured walk keeps the approved design facing into the room',()=>{
  const reversed=polygon([[0,0],[0,4000],[4000,4000],[4000,0]]);
  const frame=measuredFrame(reversed,[],details,3);
  const result=compareApproved(frame,{units:[unit]},{along:0,inset:0},rules);
  const point=frame.world(result.units[0]);
  assert.ok(Math.abs(point.x-200)<1e-6&&Math.abs(point.y-200)<1e-6);
});
