import test from 'node:test';
import assert from 'node:assert/strict';
import {loopEdges} from '../curves.js';
import {alignmentBox,alignmentReferences,alignmentGaps,placementGuides,pickAlignmentPoint,alignProducts,alignUnder,alignWithOpening,markedGapRange,checkExact} from '../placement.js';

function rect(x,y,w,h){
  const edges=loopEdges([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]);
  edges.forEach((e,i)=>e.index=i);
  return {x,y,w,h,edges};
}
const run={...rect(0,2000,6200,250),kind:'Beam',name:'Beam #1 on W1',topLimit:2750};
const mark={x:1171,y:2927,w:4031,h:1151};
const room={edges:rect(0,0,6200,5000).edges,obstacles:[run],regions:[mark]};
const original=[{code:'MI2C',x:1338.5,y:3055,w:3696,h:895}];
const gaps=(u,refs)=>alignmentGaps(u,refs).map(g=>g.mm);

test('a beam does not replace the right wall for display, editing or centring',()=>{
  const beam={...rect(5150,0,300,5000),kind:'Beam',name:'Beam #1 on W2'};
  const frame={...room,regions:[],obstacles:[beam]};
  const units=[{x:2253.5,y:1252.5,w:1693,h:2495}];
  const get=list=>placementGuides(frame,list,0);
  const {dimensions,refs,wallRefs}=get(units);
  assert.equal(dimensions.length,5);
  assert.deepEqual(dimensions.filter(g=>g.paired).map(g=>[g.side,g.end.label,g.mm]),
    [['Right','W2',2253.5],['Right','Beam #1',1203.5]]);
  const moved=alignProducts(units,0,wallRefs,1,2700);
  assert.equal(get(moved).nearest[1].mm,1650);
  const changed=alignProducts(moved,0,get(moved).refs,1,1400);
  assert.equal(gaps(changed[0],get(changed).wallRefs)[1],2450);
  assert.deepEqual(alignProducts(changed,0,get(changed).wallRefs,'both'),units);
  assert.equal(alignProducts(units,0,refs,'x')[0].x,1728.5);
});

test('only the closest obstacle and the room wall are paired on each obstructed side',()=>{
  const obstacles=[run,{...rect(0,1500,6200,300),name:'Duct'}, {...rect(400,0,300,5000),name:'Column'}];
  const {dimensions}=placementGuides({...room,obstacles},original,0);
  assert.deepEqual(dimensions.filter(g=>g.paired).map(g=>[g.end.label,g.mm]),
    [['W4',1338.5],['Column',638.5],['W1',3055],['Beam #1',805]]);
  const free=placementGuides({...room,obstacles:[]},original,0);
  assert.equal(free.dimensions.length,4);
  assert.ok(free.dimensions.every(g=>!g.paired));
});

test('centre between the beam face and the opposite wall, or use room or mark alone',()=>{
  const refs=alignmentReferences(room,original,0);
  assert.deepEqual(gaps(original[0],refs),[1338.5,1165.5,805,1050]);
  assert.deepEqual(gaps(original[0],alignmentReferences(room,original,0,'walls')),[1338.5,1165.5,3055,1050]);
  assert.deepEqual(gaps(original[0],alignmentReferences(room,original,0,'mark')),[167.5,167.5,128,128]);
  const [u]=alignProducts(original,0,refs,'both');
  assert.deepEqual(gaps(u,refs),[1252,1252,927.5,927.5]);
  assert.equal(alignProducts(original,0,refs,'x')[0].y,3055);
  assert.equal(alignProducts(original,0,refs,'y')[0].x,1338.5);
  assert.equal(original[0].y,3055);
});

test('signed movement sets each gap exactly and rejects impossible references',()=>{
  const refs=alignmentReferences(room,original,0);
  for(let i=0;i<4;i++)assert.equal(gaps(alignProducts(original,0,refs,i,900)[0],refs)[i],900);
  assert.throws(()=>alignProducts(original,0,refs,1,-1));
  assert.throws(()=>alignProducts(original,0,[refs[1],refs[0]],'x'));
  assert.throws(()=>alignProducts(original,0,[null,refs[1]],'both'));
});

test('a short duct can be picked away from the frame centre line',()=>{
  const frame={...room,obstacles:[{...rect(4500,2170,500,350),name:'Duct',kind:'Duct'}]};
  const refs=alignmentReferences(frame,original,0);
  assert.equal(gaps(original[0],refs)[2],535);
  assert.equal(pickAlignmentPoint(frame,original,0,{x:4700,y:2517},10).y,2520);
  assert.equal(pickAlignmentPoint(frame,original,0,{x:3,y:3200},10).label,'W4');
  assert.equal(pickAlignmentPoint(frame,original,0,{x:2500,y:3210},10).kind,'point');
});

test('move all portions rigidly or use another portion as an edge',()=>{
  const pair=[{x:300,y:3000,w:1000,h:500},{x:1600,y:3000,w:1000,h:500}];
  const refs=alignmentReferences(room,pair,null);
  const group=alignProducts(pair,null,refs,'both');
  assert.deepEqual(gaps(alignmentBox(group,null),refs),[1950,1950,1125,1125]);
  const single=alignmentReferences(room,group,0);
  assert.equal(single[1].label,'Portion 2');
  assert.equal(gaps(group[0],single)[1],300);
  assert.equal(alignProducts(group,0,single,1,450)[1],group[1]);
});

test('under-run shortcut centres on the measured ends and needs height information',()=>{
  const [u]=alignUnder(original,0,run);
  assert.deepEqual([u.x,u.y],[1252,1677.5]);
  assert.throws(()=>alignUnder(original,0,{...run,topLimit:null}));
  const skew={...run,edges:loopEdges([{x:0,y:2000},{x:6200,y:2000},{x:6200,y:2250},{x:400,y:2250}])};
  assert.equal(alignUnder(original,0,skew)[0].x,1352);
});

test('align to a door or tilted opening without changing distance to the wall',()=>{
  const [door]=alignWithOpening(original,0,{start:{x:2200,y:0},end:{x:3200,y:0}});
  assert.equal(door.x+door.w/2,2700);
  assert.equal(door.y,original[0].y);
  const [tilt]=alignWithOpening(original,0,{start:{x:1000,y:0},end:{x:2000,y:1000}});
  assert.equal(tilt.x-tilt.y,original[0].x-original[0].y);
  assert.equal(tilt.x+tilt.w/2+tilt.y+tilt.h/2,2000);
});

test('CL2B duct gap 1470 to 1400 moves only the product and keeps the mark',()=>{
  const regions=[{x:2148,y:3583,w:2744,h:1192}];
  const duct={...run,kind:'Duct',name:'AC duct #2 on W1',gap:152.4};
  const frame={...room,obstacles:[duct],regions,zones:[],reviews:[]};
  const u=[{code:'CL2B',x:2186,y:3720,w:2668,h:918}];
  const objects=new Map(),refs=alignmentReferences(frame,u,0,'nearest',objects);
  assert.equal(objects.get('AC duct #2').mm,1470);
  const g=alignmentGaps(u[0],refs);
  assert.equal(g[2].mm,1470);
  assert.deepEqual(markedGapRange(frame,u[0],g[2]),{min:1333,max:1607});
  const next=alignProducts(u,0,refs,2,1400);
  assert.deepEqual(gaps(next[0],refs),[2186,1346,1400,432]);
  assert.deepEqual(gaps(next[0],alignmentReferences(frame,next,0,'mark')),[38,38,67,207]);
  assert.deepEqual(gaps(next[0],alignmentReferences(frame,next,0,'walls')),[2186,1346,3650,432]);
  assert.equal(u[0].y,3720);
  const issues=gap=>checkExact(frame,alignProducts(u,0,refs,2,gap),{wallGap:152.4,obstacleGap:152.4,portionGap:304.8},3200,315,2438.4).issues;
  assert.deepEqual(issues(1400),[]);
  assert.match(issues(1200).join(' '),/marked area/);
});

test('gap bounds follow the edited side for asymmetric margins',()=>{
  const refs=alignmentReferences(room,original,0);
  const g=alignmentGaps(original[0],refs);
  assert.deepEqual(g.map(v=>markedGapRange(room,original[0],v)),[
    {min:1171,max:1506},{min:998,max:1333},{min:677,max:933},{min:922,max:1178}
  ]);
});

test('edit a 1618 mm gap from either frame without moving its neighbour',()=>{
  const units=[{x:359.5,y:3000,w:1868,h:1318},{x:3845.5,y:2672.3,w:1318,h:1868}];
  for(const i of [0,1]){
    const refs=alignmentReferences({...room,regions:[]},units,i),side=1-i;
    assert.equal(refs[side].portion,1-i);
    assert.equal(gaps(units[i],refs)[side],1618);
    const moved=alignProducts(units,i,refs,side,1500);
    assert.equal(moved[1-i],units[1-i]);
    assert.equal(moved[1].x-moved[0].x-moved[0].w,1500);
    assert.equal(moved[i].y,units[i].y);
  }
});
