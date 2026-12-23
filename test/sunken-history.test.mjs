import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {drawingOrder,bottomHeight,geometry,exportDxf,requireBeamDrop,wallsFor} from '../model.js';
import {roomFile,openRoomFile,reviewRoom} from '../handoff.js';
import {layoutHeight,layoutSlab,zoneChecks,previewLayouts,checkExact,measuredFrame} from '../placement.js';
import {EditHistory,packHistory,restoreHistory} from '../edit-history.js';
import {cloudDocument,editRecord} from '../cloud-store.js';
import {savedLayout} from '../quote-rooms.js';

const walls=rectangleWalls(6200,4200);
const site={type:'survey',site:'Test',slab:3000};
const slab={type:'feature',kind:'SunkenSlab',uid:'slab1',wall:0,run:0,span:3100,width:1400,gap:0,side:1,
  positionSource:'measured offsets',drop:300};
const pipe={...slab,uid:'p',kind:'Pipe',width:100,span:2100,gap:300,run:450,
  heightReading:{from:'sunken',slabId:slab.uid,mm:120},drop:null};
const u={x:200,y:200,w:2668,h:918,rotated:false,family:'CL',code:'CL2B',finish:'WH',consoles:4};
const frame=(f=slab,extra=[])=>({...measuredFrame(walls,[f,...extra],site),previewSlabs:true});
const rules={wallGap:152.4,obstacleGap:152.4,portionGap:304.8,wardrobeGap:152.4};
const catalog={geometryRevision:'1',designs:[{code:'CL',installationDrop:330,colours:[{code:'WH'}],
  sizes:[{code:u.code,cols:2,rows:2,consoles:4}]}]};
const engine={params:()=>rules,outerOf:()=>({colsSide:u.w,rowsSide:u.h}),
  plan:()=>({options:[{designCode:'CL',units:[u]}]})};

test('full, partial and multiple crossings use the lowest relevant measured slab',()=>{
  const f=frame(),outside={...u,x:3300};
  for(const x of [200,2000,3099]){
    const list=[{...u,x}];
    assert.equal(layoutHeight(f,list,null,[330]).finished,2370);
    assert.match(checkExact(f,list,rules,3000,330).issues.join(),/Below the minimum/);
    assert.equal(checkExact(f,list,rules,3000,330,2350).issues.length,0);
    assert.match(zoneChecks(f,list).join(),/before quoting/);
  }
  assert.equal(layoutHeight(f,[outside],null,[330]).finished,2670);
  assert.equal(layoutSlab(f,[{...u,x:3100}]),3000);
  assert.deepEqual(zoneChecks(f,[outside]),[]);
  const two=frame(slab,[{...slab,uid:'second',run:3100,drop:460}]);
  assert.equal(layoutSlab(two,[u,outside]),2540);
  assert.equal(layoutSlab(two,[u]),2700);
});
test('slab height agrees with direct overlap at edges and across 1000 varied placements',()=>{
  const f=frame({...slab,run:900,gap:650,span:2200,width:1300});
  let seed=731;
  const next=max=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%max;};
  const verify=box=>{
    const overlap=box.x<3100&&box.x+box.w>900&&box.y<1950&&box.y+box.h>650;
    assert.equal(layoutSlab(f,[box]),overlap?2700:3000,JSON.stringify(box));
  };
  for(const delta of [-1,0,1]){
    verify({x:3100+delta,y:800,w:450,h:450});
    verify({x:450+delta,y:800,w:450,h:450});
    verify({x:1000,y:1950+delta,w:450,h:450});
    verify({x:1000,y:200+delta,w:450,h:450});
  }
  for(let i=0;i<1000;i++){
    const w=100+next(3000),h=100+next(2000);
    verify({x:next(6200-w),y:next(4200-h),w,h});
  }
});
test('L shaped sunken slab leaves its cutout usable',()=>{
  const outline=[[0,0],[3100,0],[3100,450],[500,450],[500,1400],[0,1400]].map(([x,y])=>({x,y}));
  const f=frame({...slab,outline});
  assert.equal(layoutSlab(f,[{...u,x:800,y:700,w:1200,h:350}]),3000);
  assert.equal(layoutSlab(f,[{...u,x:490,y:700,w:1200,h:350}]),2700);
});
test('floor reference stays fixed while linked services follow edited drops',()=>{
  const fixed={...slab,drop:null,heightReading:{from:'floor',mm:2700}};
  assert.equal(bottomHeight(fixed,3300),2700);
  assert.equal(bottomHeight(pipe,3000,[fixed]),2580);
  assert.equal(bottomHeight(pipe,3000,[{...slab,drop:400}]),2480);
  assert.equal(bottomHeight(pipe,3000,[]),null);
  assert.ok(reviewRoom(wallsFor(walls),[pipe],site).some(i=>i.blocking));
  for(const drop of [null,0,-2,3000,4000])assert.throws(()=>requireBeamDrop({...slab,drop},3000),/positive drop/);
  assert.throws(()=>requireBeamDrop(slab,null));
});
test('automatic and marked search reject too little height and keep estimated slabs blocked',()=>{
  for(const marked of [false,true]){
    const f=measuredFrame(walls,[slab],site);
    if(marked)f.regions=[{x:0,y:0,w:3000,h:1400}];
    assert.equal(previewLayouts(f,catalog,rules,engine).options.length,0);
    assert.equal(previewLayouts(f,catalog,rules,engine,{minimum:2300}).options.length,1);
  }
  assert.ok(checkExact(frame({...slab,approximate:true}),[u],rules,3000,330,2300).issues.length);
});
test('quotation rebuild refuses a saved manual overlap even at sufficient height',()=>{
  const post={format:'sunrooof-measured-post-v1',units:'mm',placements:[u],mode:'size',underBeams:false,regions:[],
    catalogRevision:'1',referenceWall:0,minimum:2300};
  const options={engine,catalog,rules,checks:()=>[]};
  const record={actions:[site,...walls,slab],post};
  assert.throws(()=>savedLayout(record,options),/Sunken slab/);
  assert.equal(savedLayout({...record,post:{...post,placements:[{...u,x:3300}]}},options).units.length,1);
});
test('JSON round trip and CAD preserve the slab identity, dimensions, drop and linked height',()=>{
  const actions=[site,...walls,slab,pipe],raw=roomFile('Test',actions);
  assert.equal(JSON.parse(raw).version,11);
  assert.deepEqual(openRoomFile(raw).actions,actions);
  const dxf=exportDxf(geometry(walls,[slab,pipe],site.slab));
  assert.match(dxf,/SunkenSlab/);assert.match(dxf,/SS1 +SUNKEN SLAB +DROP 300/);
  assert.match(dxf,/3100 x 1400/);assert.match(dxf,/DROP 120 FROM SUNKEN SLAB/);
});
test('adding the slab last never covers existing services or changes object order',()=>{
  const scene=geometry(walls,[pipe,slab],site.slab);
  const before=scene.paths.map(p=>p.layer);
  const ordered=drawingOrder(scene.paths);
  assert.equal(ordered[0].layer,'SunkenSlab');
  assert.deepEqual(scene.paths.map(p=>p.layer),before);
  assert.deepEqual(ordered.slice(1),scene.paths.filter(p=>p.layer!=='SunkenSlab'));
});
test('100 room steps round-trip with redo without uploading history or aliasing edits',()=>{
  const s=new EditHistory(),d=new EditHistory();
  for(let i=0;i<110;i++)s.push({actions:[...walls,{...site,slab:3000+i}],post:null});
  const now=s.travel(false,{actions:[...walls,site]});
  assert.equal(now.actions.at(-1).slab,3109);assert.equal(s.past.length,99);
  d.push({settings:{regions:[],mode:'auto'}});
  const raw=JSON.parse(editRecord({actions:now.actions,timeline:packHistory(s,d)}));
  assert.ok(raw.timeline.pool.length<110);
  assert.equal(cloudDocument(raw).timeline,undefined);
  restoreHistory(raw.timeline,[],s,d);
  assert.equal(d.past.length,1);
  assert.equal(s.travel(true,now).actions.at(-1).slab,3000);
  assert.equal(s.past.length,100);
  s.travel(false,now);s.push({actions:[]});assert.equal(s.future.length,0);
  restoreHistory({pool:null},[walls],s,d);
  assert.deepEqual(s.past,[{actions:walls}]);
});
