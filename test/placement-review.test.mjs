import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {markBox,measuredFrame,placementIssues,layoutLevel,previewLayouts} from '../placement.js';

const params={wallGap:152.4,obstacleGap:152.4,wardrobeGap:152.4,portionGap:304.8};
const feature=(kind,gap,drop=400)=>({type:'feature',kind,wall:0,side:1,positionSource:'measured offsets',run:0,span:4000,gap,width:300,drop});
const frame=(features=[],L=4000,W=4000)=>measuredFrame(rectangleWalls(L,W),features,{slab:3200},0);
const base={code:'X2',family:'X',finish:'white',rotated:false,consoles:2,x:1000,y:500,w:1000,h:2000};
const offset={along:0,inset:0};
const size=(code,consoles,colsSide,rowsSide)=>({code,consoles,outer:{colsSide,rowsSide}});
const catalog={designs:[{code:'X',colours:[{code:'white'}],sizes:[size('X2',2,1000,2000),size('X1',1,500,700)]}]};
const engine={params:()=>params,outerOf:s=>s.outer,plan:()=>({options:[]})};
const preview=(room,unit=base,underBeams=false)=>previewLayouts(room,catalog,null,engine,{source:{units:[unit]},offset,underBeams}).options;

test('crossing is opt-in and measured to the underside, not the slab',()=>{
  const room=frame([feature('Beam',1200)]);
  assert.ok(placementIssues(room,[base],params).length);
  assert.ok(preview(room).every(o=>!o.crossings.length));
  const [first]=preview(room,base,true);
  assert.equal(first.change,'original');
  assert.equal(first.top,2750);
  assert.equal(first.crossings[0].clearance,50);
  assert.ok(placementIssues(room,[base],params).length);
});

test('lowest crossed service governs, excluding remote beams',()=>{
  const room={...frame([feature('Beam',800,300),feature('Duct',1300,500),feature('Beam',3300,900)]),underBeams:true,underDucts:true};
  const level=layoutLevel(room,[base]);
  assert.equal(level.top,2650);
  assert.equal(level.crossings.length,2);
  assert.equal(layoutLevel(room,[{...base,y:150,h:200}]).top,null);
});

test('duct overlap needs verified measurements, beside a duct 152.4 applies',()=>{
  const room={...frame([feature('Duct',1500)]),underDucts:true};
  assert.equal(layoutLevel(room,[base]).top,2750);
  assert.deepEqual(placementIssues(room,[base],params),[]);
  const side=gap=>({...base,h:1000-gap});
  assert.deepEqual(placementIssues(room,[side(152.4)],params),[]);
  assert.ok(placementIssues(room,[side(150)],params).length);
  assert.ok(placementIssues(room,[side(0)],params).length);
});

test('cannot bypass missing or inconsistent heights, attached fittings or columns',()=>{
  for(const f of [
    {...feature('Beam',1500),approximate:true},feature('Beam',1500,null),
    feature('Beam',1500,3160),{...feature('Beam',1500),underside:2700},
    {...feature('Duct',1500),outlets:[{drop:80}]},
    {...feature('Beam',1500),sprinklers:[{type:'sidewall'}]},
    feature('Column',1500),feature('Girder',1500),
  ]){
    const room={...frame([f]),underBeams:true,underDucts:true};
    assert.ok(placementIssues(room,[base],params).length,f.kind);
    assert.equal(layoutLevel(room,[base]).top,null);
  }
});

test('match before shifting, then retain exact geometry on a 60 mm shift',()=>{
  assert.equal(preview(frame())[0].change,'original');
  const u=Object.freeze({...base,x:92.4});
  const [option]=preview(frame(),u);
  assert.equal(option.change,'shift');
  assert.ok(Math.abs(option.dx-60)<1e-6);
  assert.equal(option.dy,0);
  assert.deepEqual(option.units[0],{...u,x:152.4});
  assert.equal(u.x,92.4);
});

test('rotation preserves count and finish before suggesting a smaller SKU',()=>{
  const [a]=preview(frame([],3000,1500));
  assert.equal(a.change,'rotate');
  assert.equal(a.units[0].rotated,true);
  assert.equal(a.units[0].w,base.h);
  assert.equal(a.units[0].consoles,2);
  assert.equal(a.units[0].finish,base.finish);
  const [b]=preview(frame([],1300,1100));
  assert.equal(b.change,'smaller');
  assert.equal(b.units[0].code,'X1');
  assert.equal(b.units[0].finish,base.finish);
  assert.deepEqual(preview(frame([],700,700)),[]);
});

test('a different grid with the original count outranks a reduction',()=>{
  const extra=size('X2B',2,950,950);
  const input={designs:[{...catalog.designs[0],sizes:[...catalog.designs[0].sizes,extra]}]};
  const result=previewLayouts(frame([],1400,1400),input,null,engine,{source:{units:[base]},offset});
  assert.equal(result.options[0].change,'rearrange');
  assert.equal(result.options[0].units[0].code,'X2B');
});

test('marking uses the survey frame, reversed corners and a clipped boundary',()=>{
  const rotated=rectangleWalls(4800,3000).map(w=>({...w,angle:w.angle+28}));
  const room=measuredFrame(rotated,[],{slab:3000});
  const p={x:3150,y:1675},q=room.local(room.world(p));
  assert.ok(Math.hypot(q.x-p.x,q.y-p.y)<1e-6);
  const r=markBox(room.room,p,{x:-20,y:250});
  assert.deepEqual(r,{x:0,y:250,w:3150,h:1425});
  assert.throws(()=>markBox(room.room,p,p));
  assert.throws(()=>markBox(room.room,p,{x:2200,y:1200},[r]),/overlap/);
  assert.doesNotThrow(()=>markBox(room.room,p,{x:4600,y:1200},[r]));
});

test('a marked proposal must fill every region without adding an extra wall gap',()=>{
  const first={x:1000,y:500,w:1000,h:2000},second={...first,x:2500};
  const room={...frame(),regions:[first,second],colours:{X:'white'}};
  const other={...base,x:2500};
  assert.deepEqual(placementIssues(room,[base,other],params),[]);
  assert.ok(placementIssues(room,[base],params).length);
  assert.ok(placementIssues(room,[base,other,{...base,x:200,h:400,w:400}],params).length);
  const plan=({regions,colours})=>{
    assert.deepEqual(regions,room.regions);
    assert.deepEqual(colours,room.colours);
    return {options:[{designCode:'X',units:[base],alternatives:[{units:[base,other],designCode:'X'}]}]};
  };
  assert.deepEqual(previewLayouts(room,catalog,{}, {...engine,plan}).options[0].units,[base,other]);
});

test('marked fallback cannot escape a small region or bypass a curved wall',()=>{
  const room=measuredFrame(rectangleWalls(4000,4000,[950,0,0,0]),[],{slab:3000});
  room.regions=[{x:200,y:200,w:500,h:700}];
  assert.equal(previewLayouts(room,catalog,{},engine).options.length,0);
  room.regions=[{x:2000,y:2200,w:500,h:700}];
  const [candidate]=previewLayouts(room,catalog,{},engine).options;
  assert.equal(candidate.units[0].code,'X1');
  assert.deepEqual(placementIssues(room,candidate.units,params),[]);
  room.regions.push({x:400,y:500,w:100,h:100});
  assert.equal(previewLayouts(room,catalog,{},engine).options.length,0);
});

test('marked beam crossings still require the measured level and opt-in',()=>{
  const room={...frame([feature('Beam',1500)]),regions:[{x:900,y:450,w:1200,h:2100}]};
  const planner={...engine,plan:()=>({options:[{designCode:'X',units:[base],alternatives:[]}]})};
  assert.deepEqual(previewLayouts(room,catalog,{},planner).options,[]);
  assert.equal(previewLayouts(room,catalog,{},planner,{underBeams:true}).options[0].top,2750);
});
