import test from 'node:test';
import assert from 'node:assert/strict';
import {bottomHeight,closestFacePoint,rebuildRoutes,routeLength,routePoint,wallsFor,shiftFootprint} from '../model.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';

const root={type:'feature',kind:'Duct',wall:0,uid:'main',route:{start:{x:100,y:200},angle:0,width:100,turn:0,length:800}};
const bend={...root,uid:'bend',route:{parent:'main',relativeAngle:0,width:100,turn:1,radius:150}};
const branch={...root,uid:'branch',route:{parent:'bend',relativeAngle:90,station:50,width:60,turn:0,length:100}};
const steps=[0,90,180,270].map(angle=>({type:'wall',angle,rise:0,length:2400}));
const walls=wallsFor(steps);

test('rounded service and branch retain measured connections after a move and room-file round trip',()=>{
  const result=rebuildRoutes([root,bend,branch]);
  assert.deepEqual(result[1].route.start,{x:900,y:200});
  assert.equal(routeLength(result[1].route),Math.PI*100);
  assert.deepEqual(result[2].route.start,routePoint(result[1].route,50));
  assert.equal(result[1].outline.filter(p=>p.rise).length,2);
  const moved=rebuildRoutes([shiftFootprint(root,walls[0],30,75),bend,branch]);
  for(let i=0;i<moved.length;i++){
    assert.ok(Math.abs(moved[i].route.start.x-result[i].route.start.x-30)<1e-8);
    assert.ok(Math.abs(moved[i].route.start.y-result[i].route.start.y-75)<1e-8);
  }
  const file=roomFile('Tape test',[...steps,...moved]);
  assert.equal(JSON.parse(file).version,4);
  assert.deepEqual(openRoomFile(file).actions.filter(a=>a.route),moved);
});
test('crossing routes keep independent starts and invalid branch edits fail before saving',()=>{
  const independent={...root,uid:'crossing',route:{...root.route,start:{x:300,y:0},angle:90}};
  assert.deepEqual(rebuildRoutes([root,independent])[1].route,independent.route);
  assert.throws(()=>rebuildRoutes([root,bend,{...branch,route:{...branch.route,station:480}}]),/exceeds/);
  assert.throws(()=>rebuildRoutes([root,branch]),/missing/);
});
test('beam reference follows the measured underside, including linked beams and unavailable references',()=>{
  const girder={kind:'Girder',uid:'girder',heightReading:{from:'floor',mm:3100}};
  const beam={kind:'Beam',uid:'beam',heightReading:{from:'beam',beam:'girder',mm:200}};
  const duct={heightReading:{from:'beam',beam:'beam',mm:250}};
  assert.equal(bottomHeight(duct,null,[beam,girder]),2650);
  assert.equal(bottomHeight(duct,null,[beam]),null);
  assert.equal(bottomHeight(duct,null,[beam,{...girder,heightReading:{from:'beam',beam:'beam',mm:25}}]),null);
});
test('tilted face tape projects perpendicular to the actual measured segment',()=>{
  const p=closestFacePoint({start:{x:0,y:0},end:{x:500,y:500}},{x:100,y:0});
  assert.ok(Math.abs(p.x-50)<1e-8 && Math.abs(p.y-50)<1e-8);
});
test('single wall and open passage can finish with their own scope requirements',()=>{
  const w=walls.slice(0,1);
  assert.ok(reviewRoom(w,[],{scope:'wall'}).some(i=>i.blocking&&i.target==='front'));
  const front={scope:'wall',elevations:[{wall:0,length:w[0].length,height:2800,items:[]}]};
  assert.ok(reviewRoom(w,[],front).some(i=>i.blocking&&i.target==='details'));
  assert.deepEqual(reviewRoom(w,[],{...front,slab:3000}),[]);
  assert.equal(reviewRoom(w,[],{scope:'passage',slab:3000,openSide:true}).length,0);
  assert.match(reviewRoom(w,[],{scope:'passage',slab:3000})[0].text,/apart/);
  assert.ok(reviewRoom(w,[],{scope:'room',slab:3000}).some(x=>/boundary is open/.test(x.text)));
});
