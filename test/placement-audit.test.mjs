import test from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../placement.js';
import {rectangleWalls} from '../curves.js';
const room=rectangleWalls(6200,4200), site={slab:3200};
const rules={wallGap:152.4,obstacleGap:152.4,portionGap:304.8,wardrobeGap:152.4};
const beam={type:'feature',wall:0,side:1,kind:'Beam',run:0,span:6200,gap:2950,width:300,drop:350};
const head={type:'sidewall',station:1400,fromEnd:false,branch:-1,offset:500,facing:-1,level:2750,checked:true};
const outlet={face:'a',length:900,depth:350,drop:0,fromEnd:false,across:null,offset:650,checked:true};
const duct={...beam,kind:'Duct',run:400,span:5400,gap:1300,width:750,drop:400,outlets:[outlet]};
const frame=f=>plan.measuredFrame(room,[f],site);
const unit={code:'CL2B',x:279.6,y:191,w:2668,h:918};
test('a projected outlet constrains the layout independently of the duct',()=>{
  const f=frame(duct);
  assert.ok(plan.placementIssues({...f,underDucts:true},[unit],rules).some(s=>/outlet/i.test(s)));
  assert.deepEqual(plan.placementIssues(f,[{...unit,x:2850}],rules),[]);
  const other=frame({...duct,outlets:[{...outlet,face:'b',fromEnd:true}]});
  assert.ok(plan.placementIssues(other,[{...unit,x:3000,y:2250}],rules).some(s=>/outlet/i.test(s)));
});
test('side sprinkler and its branch remain independent when crossing is on',()=>{
  const f={...frame({...beam,sprinklers:[head]}),underBeams:true};
  for(const y of [2350,2650])assert.ok(plan.placementIssues(f,[{...unit,y,h:120}],rules).some(s=>/sprinkler/i.test(s)));
  assert.deepEqual(plan.placementIssues(f,[{...unit,y:2550,h:120,x:2500}],rules),[]);
  assert.ok(plan.zoneChecks({...f,top:null},[unit]).length);
});
test('crossing arithmetic alone cannot authorise a finished height or price',()=>{
 const f={...frame({...beam,drop:3100}),underBeams:true};
 const u={...unit,y:2600};
 const {top}=plan.layoutLevel(f,[u]);assert.equal(top,50);
 assert.ok(plan.zoneChecks({...f,top},[u]).some(v=>/height/i.test(v)));
});
test('quote by commercial area before grouping, including repeated area names',()=>{
 const list=[{area:'Study',family:'MI',finish:'WH',consoles:1},{area:'Dining',family:'MI',finish:'WH',consoles:3}];
 const groups=plan.commercialGroups(list);
 assert.deepEqual(groups.map(g=>g.length),[1,1]);
 assert.equal(plan.commercialGroups(list.map(u=>({...u,area:'Study'}))).length,1);
 assert.equal(plan.commercialGroups(list.map((u,i)=>({...u,area:'Study',areaId:String(i)}))).length,2);
});

test('8 ft ceiling limit is adjustable, exact and distinct from lowered assembly thickness',()=>{
  assert.equal(plan.defaultMinimum,2438.4);
  assert.equal(plan.heightCheck(2768.4,null,[315,330]).reason,'');
  assert.match(plan.heightCheck(2768.39,null,[330]).reason,/Below/);
  assert.equal(plan.heightCheck(2700,null,[330],2300).finished,2370);
  assert.equal(plan.heightCheck(3200,2650,[330]).pending,true);
  assert.equal(plan.heightCheck(3200,2650,[330],2650).blocked,true);
  assert.throws(()=>plan.heightCheck(3200,null,[330],0));
});
test('impossible crossing is rejected before the choice reaches pricing',()=>{
  const u={...unit,y:2600,rotated:false,consoles:2};
  const catalog={designs:[{code:'CL',sizes:[]}]};
  const engine={params:()=>rules,plan:()=>({options:[{designCode:'CL',units:[u]}]})};
  const options=minimum=>plan.previewLayouts(frame(beam),catalog,null,engine,{underBeams:true,minimum});
  assert.equal(options().options[0].top,2800);
  assert.equal(options(2800).options.length,0);
  assert.match(options(2800).rejected[0],/2800/);
  assert.equal(options(2700).options[0].top,2800);
});
test('draft replays only valid regions, dimensions and finishes and ignores imported prices',()=>{
  const u={...unit,family:'CL',finish:'WH',rotated:false};
  const file={format:'sunrooof-measured-post-v1',units:'mm',mode:'marked',underBeams:true,minimum:2510,billing:'separate',
    referenceWall:0,catalogRevision:'current',regions:[{x:0,y:0,w:3200,h:1600}],placements:[u],quotes:[{subtotal:1}]};
  const cat={geometryRevision:'current',designs:[{code:'CL',colours:[{code:'WH'}]}]};
  const parse=patch=>plan.readPostSelection({...file,...patch},frame(beam),cat,false);
  const saved=parse({});
  assert.equal(saved.quotes,undefined);
  assert.deepEqual(saved.colours,{CL:'WH'});
  assert.equal(saved.minimum,2510);
  assert.equal(saved.stale,false);
  assert.equal(parse({catalogRevision:'old'}).stale,true);
  assert.equal(plan.sameSelection(saved.restore,[u]),true);
  for(const patch of [{x:300},{rotated:true},{finish:'TK'},{w:2000}])
    assert.equal(plan.sameSelection(saved.restore,[{...u,...patch}]),false);
  for(const patch of [{mode:'approved'},{minimum:-4},{billing:'auto'},{regions:[]},
    {regions:[...file.regions,...file.regions]},{regions:[{x:1,y:0,w:6200,h:200}]}])assert.throws(()=>parse(patch));
});
test('columns are searched in the same order regardless of drawing order',()=>{
  const objects=[2000,400,1200,4000,3600,5800,3300].map((run,i)=>({...beam,kind:'Column',run,gap:i*400,span:250,width:250}));
  const obs=list=>plan.measuredFrame(room,list,site).obstacles;
  assert.deepEqual(obs(objects),obs(objects.reverse()));
});
