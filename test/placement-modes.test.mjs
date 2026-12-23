import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {searchSizes,exactProduct,checkExact,productGaps,measuredFrame,previewLayouts,
  readPostSelection,sameSelection} from '../placement.js';

const params={wallGap:152.4,obstacleGap:152.4,wardrobeGap:152.4,portionGap:304.8};
const size={code:'MI4C',cols:4,rows:3,consoles:12,outer:{colsSide:1697,rowsSide:3696}};
const design={code:'MI',name:'Minimalist',installationDrop:315,colours:[{code:'BZ'}],sizes:[size]};
const catalog={designs:[design],geometryRevision:'A'};
const engine={outerOf:s=>s.outer,params:()=>params};
const spec={family:'MI',code:'MI4C',finish:'BZ'};
const centre={x:1500,y:2500};
const u=exactProduct(catalog,engine,spec,centre);
const frame=(objects=[],slab=3200)=>measuredFrame(rectangleWalls(6200,5000),objects,{slab});
const beam={type:'feature',kind:'Beam',wall:0,side:1,run:0,span:6200,width:400,
  gap:2000,positionSource:'measured offsets',drop:400};
const issues=(f,units)=>checkExact(f,units,params,3200,315).issues;

test('exact grid search and rotation preserve the catalogue code and finish',()=>{
  for(const q of ['4 × 3','4x3','4 cross 3','4 by 3 minimalist','MI4C','mi 4 * 3'])
    assert.deepEqual(searchSizes(catalog,q),[{family:'MI',size}]);
  assert.deepEqual(searchSizes(catalog,'4x2'),[]);
  const rotated=exactProduct(catalog,engine,{...spec,rotated:true},centre);
  assert.deepEqual([rotated.w,rotated.h,rotated.x,rotated.y],[3696,1697,-348,1651.5]);
  assert.ok(issues(frame(),[rotated]).length);
  assert.throws(()=>exactProduct(catalog,engine,{...spec,finish:'unknown'},centre));
});

test('manual placement checks the full outside frame and space between portions',()=>{
  const f=frame(),other={...u,x:u.x+u.w+304.8};
  assert.deepEqual(issues(f,[u,other]),[]);
  assert.ok(issues(f,[u,{...other,x:other.x-.1}]).length);
  assert.ok(issues(f,[{...u,x:152.39}]).length);
  assert.deepEqual(issues(f,[{...u,x:152.4}]),[]);
  const readings=productGaps(f,[u,other],0);
  assert.deepEqual(readings.walls.map(g=>g.mm),[651.5,3851.5,652,652]);
  assert.deepEqual(readings.wallDistances.map(g=>g.mm),[652,3851.5,652,651.5]);
  assert.ok(Math.abs(readings.objects[0].mm-304.8)<1e-6);
});

test('below a beam needs opt-in and sufficient height, with a separate vertical gap',()=>{
  const f=frame([beam]);
  assert.match(issues(f,[u])[0],/Beam/);
  f.underBeams=true;
  const level=checkExact(f,[u],params,3200,315);
  assert.deepEqual(level.issues,[]);
  assert.equal(level.top,2750);
  assert.equal(productGaps({...f,top:level.top},[u],0).objects[0].vertical,50);
  assert.ok(checkExact(f,[u],params,3200,315,2750).issues.length);
  assert.ok(issues({...frame([{...beam,drop:null}]),underBeams:true},[u]).length);
});

test('ranked whole room and marked results are distinct legal layouts, at most three',()=>{
  const f=frame();
  const alternatives=[u,u,{...u,x:20},{...u,x:1600},{...u,x:2700},{...u,x:3500}].map(v=>({units:[v]}));
  const planner={...engine,plan:()=>({options:[{designCode:'MI',units:[u],alternatives}]})};
  const run=()=>previewLayouts(f,catalog,{},planner).options.map(o=>o.units[0].x);
  assert.deepEqual(run(),[u.x,1600,2700]);
  f.regions=[{x:500,y:500,w:3000,h:4000}];
  assert.deepEqual(run(),[u.x,1600]);
  assert.deepEqual(productGaps(f,[u],0).margins,[151.5,1151.5,152,152]);
  f.slab=2610;
  assert.deepEqual(run(),[]);
  assert.ok(checkExact(f,[u],params,f.slab,315).issues.length);
});

test('a changed saved size cannot bypass catalogue dimensions by supplying its own gaps',()=>{
  const f=frame();
  const file={format:'sunrooof-measured-post-v1',units:'mm',mode:'size',regions:[],underBeams:false,
    referenceWall:f.reference,catalogRevision:'A',placements:[{...u,w:10,gaps:{}}]};
  const selection=readPostSelection(file,f,catalog,false);
  assert.equal(selection.stale,false);
  assert.equal(sameSelection(selection.restore,[exactProduct(catalog,engine,selection.manual[0],centre)]),false);
  assert.throws(()=>readPostSelection({...file,placements:[u,{...u,family:'CL'}]},f,catalog,false));
});

test('door and window distances use their opening edges without reserving additional space',()=>{
  const f=frame([{kind:'Door',wall:0,run:800,span:900},{kind:'Window',wall:1,run:1500,span:900}]);
  assert.equal(f.obstacles.length,0);
  assert.deepEqual(issues(f,[u]),[]);
  assert.deepEqual(productGaps(f,[u],0).objects.map(o=>o.mm),[652,3851.5]);
});

test('blocked searches reopen the revised limits without restoring a prior fit',()=>{
  const f=frame(),region={x:450,y:600,w:100,h:3250};
  const blocked={format:'sunrooof-measured-post-v1',units:'mm',mode:'marked',regions:[region],
    minimum:3600,pendingFit:true,review:true,underBeams:false,referenceWall:f.reference,
    catalogRevision:'A',placements:[]};
  const result=readPostSelection(blocked,f,catalog,false);
  assert.deepEqual(result.regions,[region]);assert.equal(result.minimum,3600);
  assert.equal(result.restore,undefined);
  for(const change of [{review:false},{pendingFit:false},{regions:[]},{adjusted:true},{minimum:-1}]){
    assert.throws(()=>readPostSelection({...blocked,...change},f,catalog,false));
  }
  const manual=readPostSelection({...blocked,regions:[],mode:'size',placements:[u]},f,catalog,false);
  assert.deepEqual(manual.manual,[u]);assert.equal(manual.restore,undefined);
});
