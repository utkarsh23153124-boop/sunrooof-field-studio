import test from 'node:test';
import assert from 'node:assert/strict';
import {roomHeight,measuredHeight,acDrop,levels,wallsFor,geometry,exportDxf,routeFootprint,rebuildRoutes} from '../model.js';
import {openRoomFile,roomFile,reviewRoom,surveyRevision,surveyChecks,frontPaths,appendFronts,sharedOpenings} from '../handoff.js';
import {validateElevation} from '../survey-storage.js';

const steps=[0,90,180,270].map(angle=>({type:'wall',angle,length:4000,rise:0}));
const walls=wallsFor(steps);
const survey={type:'survey',site:'Lab',slab:3200};
const box={shape:'box',left:500,bottom:195,label:'Electrical box',width:230,height:95};
const run={shape:'run',left:820,bottom:2100,label:'Pipe',width:820,height:2600};
const view={wall:0,length:4000,height:3100,items:[box,run]};
const stairs={type:'feature',kind:'Stair',wall:0,side:1,run:200,gap:50,width:800,span:2100,stairs:{count:7,rise:160,direction:'along'}};
const withView={...survey,scope:'wall',elevations:[view]};

test('wall-only survey requires a front, and warns after wall length changes',()=>{
  assert.ok(reviewRoom(walls,[],{...survey,scope:'wall'}).some(i=>i.target==='front'&&i.blocking));
  assert.deepEqual(reviewRoom(walls,[],withView),[]);
  assert.ok(reviewRoom([{...walls[0],length:3900}],[],withView).some(i=>i.target==='front'&&i.blocking));
  assert.ok(reviewRoom(walls,[],{...survey,scope:'fragment'}).some(i=>i.blocking));
});
test('front view, pipe endpoints and stair detail survive editable backup and DXF',()=>{
  const actions=[...steps,stairs,withView],file=roomFile('West',actions);
  assert.equal(JSON.parse(file).version,5);
  assert.deepEqual(openRoomFile(file).actions,actions);
  const paths=frontPaths(view);
  assert.deepEqual(paths[1].points[0],{x:500,y:2810});
  assert.deepEqual(paths[2].points,[{x:820,y:1000},{x:820,y:500}]);
  const scene=geometry(steps,[stairs],3200);
  assert.equal(scene.paths.filter(p=>p.layer==='Stair').length,9);
  appendFronts(scene,[view]);
  const dxf=exportDxf(scene);
  assert.match(dxf,/Field_Elevation/);assert.match(dxf,/Electrical box/);
  assert.match(dxf,/7 treads/);assert.doesNotMatch(dxf,/NaN|Infinity/);
});
test('invalid fittings, zero-length lines and nonsensical flights fail validation',()=>{
  for(const f of [{...box,width:5000},{...box,bottom:-1},{...box,label:'bad\nname'},{...run,height:2100}]){
    assert.throws(()=>validateElevation({...view,items:[f]}));
    assert.throws(()=>openRoomFile(roomFile('Test',[...steps,{...withView,elevations:[{...view,items:[f]}]}])));
  }
  assert.throws(()=>openRoomFile(roomFile('Test',[...steps,{...stairs,stairs:{...stairs.stairs,count:1.5}}])));
});
test('inventory check expires when wall, service or height changes',()=>{
  const checked={...survey,confirmed:surveyRevision(walls,[],survey)};
  assert.deepEqual(surveyChecks(walls,[],checked),[]);
  for(const args of [[walls,[stairs],checked],[walls,[],{...checked,slab:3210}],[walls.slice(0,3),[],checked]])
    assert.ok(surveyChecks(...args).some(i=>i.target==='confirm'));
});
test('changed openings invalidate the shared wall check',()=>{
  const door={type:'feature',kind:'Door',wall:0,run:600,span:900,height:2000,positionSource:'measured offsets'};
  const details={...survey,connections:[{wall:0,room:'Hall',length:4000,openings:sharedOpenings([door],0)}]};
  assert.deepEqual(reviewRoom(walls,[door],details),[]);
  assert.ok(reviewRoom(walls,[{...door,run:650}],details).some(i=>i.target==='connections'&&i.blocking));
});
test('a duct reducer keeps the centreline and links the next run at the narrow end',()=>{
  const route={start:{x:100,y:200},angle:0,width:400,endWidth:200,turn:0,length:650};
  const parent={type:'feature',kind:'Duct',wall:0,route,uid:'a'};
  const next={...parent,uid:'b',route:{parent:'a',width:200,length:300,turn:0,relativeAngle:0}};
  const [a,b]=rebuildRoutes([parent,next]);
  assert.equal(a.outline[1].y,100);assert.equal(a.outline[2].y,300);
  assert.deepEqual(b.route.start,{x:750,y:200});
  assert.throws(()=>routeFootprint({...route,endWidth:0}));
  assert.throws(()=>routeFootprint({...route,turn:1,radius:180}));
});

test('AC drop follows the surveyed floor reading and current slab through backup and CAD export',()=>{
  const unit={type:'feature',kind:'AC',wall:0,side:1,run:1400,span:1000,width:1000,gap:1100,
    heightReading:{from:'floor',mm:2700},positionSource:'measured offsets'};
  const ac=openRoomFile(roomFile('Office',[...steps,survey,unit])).actions.at(-1);
  assert.equal(acDrop(ac,3000),300);
  assert.equal(acDrop(ac,3200),500);
  assert.equal(acDrop(ac,2700),0);
  assert.equal(acDrop({...ac,localSlab:3100},3200),400);
  assert.equal(acDrop(ac,null),null);
  assert.equal(acDrop(ac,2600),null);
  assert.equal(acDrop({...ac,heightReading:null},3200),null);
  assert.match(levels(ac,3000),/2700 mm above floor.*drop below slab 300 mm/);
  assert.match(exportDxf(geometry(steps,[ac],3200)),/Calculated drop below slab 500 mm/);
  assert.equal(ac.depth,undefined);
  assert.equal(ac.drop,undefined);
});

test('room heights require a positive reading and a known surface, including on older drafts',()=>{
  for(const ref of ['', 'unknown', 'constructor'])assert.throws(()=>measuredHeight(ref,3000));
  for(const mm of [0,-1,Infinity,NaN,null])assert.throws(()=>measuredHeight('slab',mm));
  assert.deepEqual(roomHeight(survey),{ref:'slab',mm:3200});
  const draft=openRoomFile(roomFile('Legacy',steps));
  assert.equal(draft.actions.length,4);
  for(const scope of ['room','passage','wall']){
    assert.ok(reviewRoom(walls,[],{scope}).some(i=>i.target==='details'&&i.blocking));
  }
  for(const extra of [{slab:null,overhead:{ref:'x',mm:3000}},{overhead:{ref:'shed',mm:3200}}]){
    assert.throws(()=>openRoomFile(roomFile('Invalid',[...steps,{...survey,...extra}])));
  }
});

test('all height references survive handoff and only a slab gives an automatic slab drop',()=>{
  const ac={kind:'AC',heightReading:{from:'floor',mm:2700}};
  for(const ref of ['slab','ceiling','shed']){
    const details={...survey,...measuredHeight(ref,3200)};
    const saved=openRoomFile(roomFile('Room',[...steps,details])).actions.at(-1);
    assert.deepEqual(roomHeight(saved),{ref,mm:3200});
    assert.ok(!reviewRoom(walls,[],saved).some(i=>i.target==='details'&&i.blocking));
    assert.equal(acDrop(ac,saved.slab),ref==='slab'?500:null);
    const confirmed=surveyRevision(walls,[],saved);
    for(const edit of [measuredHeight(ref,3100),measuredHeight(ref==='shed'?'ceiling':'shed',3200)]){
      assert.ok(surveyChecks(walls,[],{...saved,...edit,confirmed}).some(i=>i.target==='confirm'));
    }
  }
});
