import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue,gapTypes,fullHeightKinds,drawnRoute,pipeHeightIssue,requireSiteMeasurements,serviceDiameter,windowSill,pipeKinds,bottomHeight,geometry,wallsFor} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';
import {inspectRoom} from '../room-inspect.js';
import {roomMesh} from '../room-preview.js';

const site={type:'survey',site:'Room',slab:3180},steps=rectangleWalls(6200,5000);
const f={type:'feature',kind:'ACPipe',wall:0,run:500,span:1000,side:1,gap:200,width:150,positionSource:'measured offsets'};
const check=change=>requireSiteMeasurements({...f,...change},site.slab);

test('Openings require a positive height, windows also need a sill or a top gap',()=>{
  for(const kind of ['Door','Window','Opening','WallCutout']){
    for(const height of [undefined,null,0,NaN,-1,3300])assert.throws(()=>check({kind,height,sill:0,topDrop:0}));
    check({kind,height:2100,sill:0,topDrop:0});
  }
  check({kind:'Opening',openSide:true});
  assert.throws(()=>check({kind:'Window',height:1200}));
  assert.throws(()=>check({kind:'Window',height:1200,sill:2000}));
  assert.equal(windowSill(3180,1200,500),1480);
  assert.equal(windowSill(3180,1200,1980),0);
  assert.throws(()=>windowSill(null,1200,500));
  assert.throws(()=>windowSill(3180,1200,1981));
});

test('A single usable height reference is required, and the whole service must fit',()=>{
  for(const kind of [...pipeKinds,'AC','Duct','Grille','CableTray','Girder']){
    const item={kind,depth:150};
    assert.throws(()=>check(item));
    for(const mm of [0,-1,3500,NaN])assert.throws(()=>check({...item,heightReading:{from:'floor',mm}}));
    check({...item,heightReading:{from:'floor',mm:2600}});
    check({...item,drop:200});
    assert.throws(()=>check({...item,drop:3180}));
    assert.throws(()=>check({...item,heightReading:{from:'beam',beam:'lost',mm:50}}));
  }
  assert.throws(()=>check({drop:149}));
  assert.throws(()=>check({kind:'Duct',drop:200}));
  check({kind:'Duct',section:'round',drop:150});
  assert.throws(()=>check({kind:'Duct',depth:201,drop:200}));
  const beam={kind:'Beam',uid:'a',drop:500},pipe={...f,heightReading:{from:'beam',mm:200,beam:'a'}};
  requireSiteMeasurements(pipe,3180,[beam]);
  assert.equal(bottomHeight(pipe,3180,[beam]),2480);
});

test('A diagonal pipe uses the actual diameter in the height check and 3D',()=>{
  const outline=[{x:0,y:0},{x:3000,y:4000},{x:2920,y:4060},{x:-80,y:60}];
  for(const shape of [{freeRun:true},{edgePipe:true}]){
    const pipe={...f,...shape,outline,width:4060,drop:150};
    assert.equal(serviceDiameter(pipe),100);
    check(pipe);
    const scene=geometry(steps,[pipe],3180);
    const item=inspectRoom(scene,[pipe],3180).byFeature.get(pipe);
    assert.equal(item.lo,3030);assert.equal(item.hi,3130);
  }
});

test('Older surveys can open and review missing measurements without inventing positions in 3D',()=>{
  const door={type:'feature',kind:'Door',wall:1,run:1000,span:1000,positionSource:'measured offsets'};
  const saved=openRoomFile(roomFile('Room',[site,...steps,door,f])).actions;
  const objects=saved.filter(o=>o.type==='feature');
  assert.equal(objects.length,2);
  assert.equal(bottomHeight(objects[1],site.slab),null);
  assert.deepEqual(reviewRoom(wallsFor(steps),objects,site).filter(i=>i.blocking).map(i=>i.index),[0,1]);
  const scene=geometry(steps,objects,3180);
  assert.equal(roomMesh(scene,objects,3180).omitted,2);
});

test('A low reading needs approval at the actual floor clearance, including referenced heights',()=>{
  for(const kind of pipeKinds){
    const issue=reading=>pipeHeightIssue({...f,kind,heightReading:reading},3180);
    assert.equal(issue(null),'missing');
    assert.equal(issue({from:'floor',mm:0}),'invalid');
    assert.equal(issue({from:'floor',mm:999}),'low');
    assert.equal(issue({from:'floor',mm:1000}),'');
    assert.equal(issue({from:'slab',mm:200}),'');
    assert.equal(issue({from:'slab',mm:3000}),'low');
    assert.equal(issue({from:'slab',mm:3000,confirmedBottomMm:180}),'');
    assert.equal(issue({from:'floor',mm:200,confirmedBottomMm:180}),'low');
    const pipe={...f,kind,heightReading:{from:'beam',beam:'a',mm:200,confirmedBottomMm:480}};
    const beam={kind:'Beam',uid:'a',drop:2500};
    assert.equal(pipeHeightIssue(pipe,3180,[beam]),'');
    assert.equal(pipeHeightIssue(pipe,3200,[beam]),'low');
  }
});
test('Legacy low pipes stay in the plan, out of 3D and flagged until checked',()=>{
  for(const confirmed of [true,false]){
    const pipe={...f,heightReading:{from:'floor',mm:180,...confirmed?{confirmedBottomMm:180}:{}}};
    const saved=openRoomFile(roomFile('Room',[site,...steps,pipe])).actions.at(-1);
    assert.equal(bottomHeight(saved,3180),180);
    const scene=geometry(steps,[saved],3180);
    assert.equal(roomMesh(scene,[saved],3180).omitted,confirmed?0:1);
    assert.equal(reviewRoom(wallsFor(steps),[saved],site).some(i=>i.blocking),!confirmed);
  }
});

test('Zero and above-slab pipe heights are flagged in both the 3D list and survey review',()=>{
  for(const mm of [0,3100]){
    const pipe={...f,heightReading:{from:'floor',mm}};
    const scene=geometry(steps,[pipe],3180);
    assert.ok(inspectRoom(scene,[pipe],3180).byFeature.get(pipe).reason);
    assert.ok(reviewRoom(wallsFor(steps),[pipe],site).some(i=>i.blocking));
  }
});

test('One confirmation covers all four bends and straight sections after reopening',()=>{
  const heightReading={from:'floor',mm:230,confirmedBottomMm:230};
  const base={...f,route:{width:150,start:{x:0,y:650}},heightReading};
  const legs=[0,90,0,90,0].map((angle,i)=>({angle,value:950,uid:'leg'+i}));
  const route=drawnRoute(base,legs,wallsFor(steps));
  const saved=openRoomFile(roomFile('Room',[site,...steps,...route])).actions.filter(f=>f.type==='feature');
  assert.equal(saved.length,9);
  for(const item of saved){
    assert.equal(bottomHeight(item,3180,saved),230);
    assert.equal(pipeHeightIssue(item,3180,saved),'');
  }
});

test('Every catalogue item with required levels blocks both entry and legacy handoff if missing',()=>{
  const walls=wallsFor(steps);
  for(const kind of Object.keys(catalogue)){
    if(['Pool','Lift','Stair','WallFace'].includes(kind))continue;
    const item={...f,kind,...(kind==='Ceiling'?{ceilingRole:'level'}:{}),depth:150};
    assert.throws(()=>requireSiteMeasurements(item,site.slab),kind);
    assert.ok(reviewRoom(walls,[item],site).some(i=>i.blocking),kind);
    if(gapTypes.has(kind))Object.assign(item,{height:1800,sill:0,topDrop:200});
    else if(fullHeightKinds.has(kind))item.height=site.slab;
    else item.drop=450;
    requireSiteMeasurements(item,site.slab);
    assert.equal(reviewRoom(walls,[item],site).some(i=>i.blocking),false,kind);
    const placed={...item,positionSource:'placed on plan'};
    assert.ok(reviewRoom(walls,[placed],site).some(i=>i.blocking),kind+' needs a measured position');
  }
});

test('Broken readings, fixture sizes and unresolved wall offsets cannot clear review',()=>{
  for(const kind of fullHeightKinds){
    for(const height of [null,NaN,0,-1,3200])assert.throws(()=>check({kind,height}));
  }
  for(const kind of ['Detector','Fan']){
    for(const width of [null,NaN,0,-1])assert.throws(()=>check({kind,width,drop:200}));
  }
  for(const from of ['floor','slab','beam','sunken','other']){
    for(const mm of [null,NaN,undefined,-1,'200'])assert.throws(()=>check({heightReading:{from,mm}}));
  }
  assert.throws(()=>check({kind:'Cove',drop:400,heightReading:{from:'floor',mm:2900}}));
  assert.throws(()=>check({kind:'Ceiling',drop:400}));
  assert.throws(()=>check({kind:'Door',openSide:true}));
  assert.throws(()=>check({kind:'Sprinkler',sprinklers:[{level:null}]}));
  const beam={...f,kind:'Beam',drop:250,fitWall:true,positionSource:'wall extent',run:0,span:6200};
  assert.ok(reviewRoom(wallsFor(steps),[beam],site).some(i=>i.blocking&&i.missing?.some(m=>m.field==='offset')));
});

test('A custom pipe footprint never substitutes the bounding box for the outside diameter',()=>{
  const outline=[{x:200,y:200},{x:2000,y:200},{x:2000,y:1400},{x:200,y:1400}];
  const item={...f,outline,run:200,width:1200,span:1800,drop:170};
  assert.throws(()=>check(item),/diameter/);
  assert.ok(reviewRoom(wallsFor(steps),[item],site).some(i=>i.blocking&&i.missing?.some(m=>m.field==='pipeDiameter')));
  item.pipeDiameter=150;
  check(item);
  const saved=openRoomFile(roomFile('Room',[site,...steps,item])).actions.at(-1);
  assert.equal(serviceDiameter(saved),150);
  assert.throws(()=>check({...item,pipeDiameter:200}));
});

test('Beam width and optional thickness never stand in for a measured drop',()=>{
  const walls=wallsFor(steps);
  const beam={...f,kind:'Beam',width:300,span:6200,run:0,gap:0,fitWall:true,
    positionSource:'wall extent',clearanceMeasured:true};
  const blocked=feature=>reviewRoom(walls,[feature],site).some(i=>i.blocking);
  for(const patch of [{},{depth:300},{depth:300,drop:200},{depth:0,drop:500},
      {depth:450,heightReading:{from:'floor',mm:2800}},
      {drop:500,underside:2500},{heightReading:{from:'floor',mm:3180}},
      {heightReading:{from:'slab',mm:0}},{heightReading:{from:'slab',mm:null}}]){
    const feature={...beam,...patch};
    assert.throws(()=>requireSiteMeasurements(feature,site.slab));
    assert.equal(blocked(feature),true,JSON.stringify(patch));
  }
  for(const patch of [{drop:500},{depth:300,drop:500},{heightReading:{from:'floor',mm:2680}}]){
    const feature={...beam,...patch};
    requireSiteMeasurements(feature,site.slab);
    assert.equal(blocked(feature),false);
    assert.equal(blocked({...feature,clearanceMeasured:false}),true);
  }
});

test('Clearing a required field from a previously complete object blocks both save and site review',()=>{
  const walls=wallsFor(steps);
  const cases=[
    ['Window',{height:1200,sill:0}],['WallCutout',{height:300,topDrop:0}],
    ['Door',{height:2100}],['Opening',{height:2100}],
    ['Duct',{depth:250,drop:420}],['SunkenSlab',{drop:380}],
    ...[...fullHeightKinds].map(kind=>[kind,{height:3100}]),
    ...[...pipeKinds,'AC','Detector','Fan','Girder','Grille','Channel','SlidingTrack','Lintel','Cove',
      'CableTray','Trapdoor','Other'].map(kind=>[kind,{heightReading:{from:'floor',mm:2600}}])
  ];
  for(const [kind,fields] of cases){
    const item={...f,kind,...fields};
    requireSiteMeasurements(item,site.slab);
    for(const field of Object.keys(fields)){
      const edited={...item,[field]:null};
      assert.throws(()=>requireSiteMeasurements(edited,site.slab),kind+' '+field);
      assert.ok(reviewRoom(walls,[edited],site).some(o=>o.blocking&&o.index===0),kind+' '+field);
    }
  }
});
