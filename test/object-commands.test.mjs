import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor, rebuildRoutes} from '../model.js';
import {objectCommand, pasteFeature, copyPositions, editFitting} from '../object-commands.js';
import {markError} from '../marked-areas.js';
import {findProductSpace} from '../product-view.js';

const walls=wallsFor(rectangleWalls(6000,4400));
const f={type:'feature',kind:'Column',wall:0,run:900,gap:750,span:300,width:250,side:1,uid:'original'};
test('Delete and Backspace are unmodified, Mac and PC object commands leave native editing alone',()=>{
  const event={target:{closest:()=>null}};
  for(const key of ['Delete','Backspace'])assert.equal(objectCommand({...event,key}),'delete');
  for(const [key,action] of Object.entries({c:'copy',v:'paste',x:'cut',d:'duplicate'})){
    for(const modifier of ['ctrlKey','metaKey'])assert.equal(objectCommand({...event,key,[modifier]:true}),action);
    assert.ok(!objectCommand({...event,key}));
  }
  for(const key of ['Delete','Backspace','c','x','v','d']){
    const e={...event,key,ctrlKey:key.length===1};
    for(const patch of [{shiftKey:true},{altKey:true},{isComposing:true},{defaultPrevented:true},{target:{closest:()=>true}},{target:{isContentEditable:true}}])
      assert.ok(!objectCommand({...e,...patch}));
    assert.ok(!objectCommand(e,true));
  }
});

test('repeated pastes get independent ids and positions and do not inherit verified gaps',()=>{
  const original={...f,clearanceMeasured:true,tapeReading:{mm:200}};
  const a=pasteFeature(walls,[original],original,'a'),b=pasteFeature(walls,[original,a],original,'b');
  assert.deepEqual([a.uid,b.uid],['a','b']);
  assert.equal(new Set([original,a,b].map(o=>o.run+','+o.gap)).size,3);
  assert.equal(a.tapeReading,undefined);
  assert.equal(a.clearanceMeasured,undefined);
  assert.equal(original.tapeReading.mm,200);
  assert.equal(pasteFeature(walls,[],original,'cut',true).run,f.run);
});

test('full-length beam moves across the room and an opening stays on its wall',()=>{
  const beam={...f,kind:'Beam',run:0,span:6000,gap:0,fitWall:true,drop:400};
  const copy=pasteFeature(walls,[beam],beam,'beam');
  assert.equal(copy.run,0);assert.ok(copy.gap>0);
  for(const kind of ['Window','Door','WallCutout']){
    const opening={type:'feature',kind,wall:0,run:0,span:1500};
    const next=pasteFeature(walls,[opening],opening,'new');
    assert.equal(next.wall,0);assert.ok(next.run>=1500);assert.equal(next.run,next.anchorDistance);
    const full={...opening,span:6000};
    assert.throws(()=>pasteFeature(walls,[full],full,'no-space'),/No space/);
  }
});

test('a copied route section keeps its geometry and has no connection to the source',()=>{
  const objects=rebuildRoutes([{...f,kind:'Pipe',route:{start:{x:600,y:750},width:100,turn:0,length:900,angle:0}},
    {...f,kind:'Pipe',uid:'child',route:{parent:'original',relativeAngle:90,width:100,turn:0,length:1300}}],walls);
  const copy=pasteFeature(walls,objects,objects[1],'new');
  assert.equal(copy.route.parent,undefined);assert.equal(copy.route.angle,90);
  assert.equal(objects[1].route.parent,'original');
  assert.deepEqual(rebuildRoutes([...objects,copy],walls).at(-1),copy);
});

test('only the selected outlet or sprinkler changes and its host survives the last deletion',()=>{
  for(const [kind,field,value] of [
    ['Duct','outlets',{face:'bottom',offset:700,fromEnd:true,across:50,length:800,depth:200,drop:100,checked:true}],
    ['FirePipe','sprinklers',{level:2800,offset:180,branch:1,station:1200,fromEnd:false,checked:true,facing:1,type:'sidewall'}]
  ]){
    const host={...f,kind,span:4000,width:500,[field]:[value]};
    const next=editFitting(walls,host,field,0,value,3100);
    assert.equal(next[field].length,2);assert.equal(next[field][1].checked,false);assert.equal(host[field].length,1);
    const empty=editFitting(walls,host,field,0,null,3100);
    assert.equal(empty.uid,host.uid);assert.equal(empty[field],undefined);
  }
});

test('marked copies and size copies respect room bounds and placement checks',()=>{
  const room={L:6200,W:4000},b={x:0,y:0,w:3000,h:4000};
  const free=Array.from(copyPositions(b,[b])).find(box=>!markError(room,[b],-1,box));
  assert.equal(free.x,3100);
  const params={wallGap:100,portionGap:150};
  const u={...b,x:100,y:100,h:3500,w:2900,code:'example'};
  assert.equal(findProductSpace({room,obstacles:[]},params,[u],u,()=>false),undefined);
  const placed=findProductSpace({room,obstacles:[]},params,[u],u,v=>v.x>=3150);
  assert.ok(placed.x>=3150&&placed.x+placed.w<=6100);
});

test('paste checks the room position of objects measured from perpendicular walls',()=>{
  const column={...f,run:1100,gap:1100,span:350,width:350};
  const neighbour={...column,wall:1,gap:4100,uid:'neighbour'};
  const free=pasteFeature(walls,[column],column,'new');
  assert.deepEqual([free.run,free.gap],[1550,1100]);
  for(const kind of ['Column','Beam']){
    const copy=pasteFeature(walls,[column,{...neighbour,kind}],column,'new');
    assert.ok(copy.run+350<=1550||copy.run>=1900||copy.gap+350<=1100||copy.gap>=1450);
  }
});

test('paste refuses a full room across walls without changing either object',()=>{
  const small=wallsFor(rectangleWalls(2000,1000));
  const left={...f,run:0,gap:0,span:1000,width:1000};
  const objects=[left,{...left,wall:1,uid:'right'}];
  const before=structuredClone(objects);
  assert.throws(()=>pasteFeature(small,objects,left,'new'),/No space/);
  assert.deepEqual(objects,before);
});

test('cut restores the exact connected branch and rejects missing or moved joints',()=>{
  const [parent,branch]=rebuildRoutes([
    {...f,kind:'Pipe',uid:'root',route:{start:{x:500,y:1600},angle:0,width:140,length:2300,turn:0}},
    {...f,kind:'Pipe',uid:'child',route:{parent:'root',relativeAngle:90,width:140,length:1000,turn:0}}
  ],walls);
  const restored=pasteFeature(walls,[parent],branch,'new',true);
  assert.deepEqual(restored,branch);
  assert.deepEqual(restored.route.start,{x:2800,y:1600});
  const moved={...parent,route:{...parent.route,length:2600}};
  const updated=rebuildRoutes([moved,restored],walls);
  assert.deepEqual(updated[1].route.start,{x:3100,y:1600});
  assert.throws(()=>pasteFeature(walls,[],branch,'new',true));
  assert.throws(()=>pasteFeature(walls,[parent,branch],branch,'new',true),/already/);
  assert.throws(()=>pasteFeature(walls,[updated[0]],branch,'new',true),/connection moved/);
});

test('cut and paste keeps an existing beam and pipe crossing at their surveyed offsets',()=>{
  const beam={...f,kind:'Beam',uid:'beam',run:0,span:6000,width:165,gap:0,
    fitWall:true,drop:70,clearanceMeasured:true,positionSource:'wall extent'};
  const pipe={...f,kind:'Pipe',uid:'pipe',wall:1,run:0,span:1430,width:170,gap:0,
    heightReading:{from:'slab',mm:205},drop:205,positionSource:'measured offsets'};
  for(const [item,other] of [[pipe,beam],[beam,pipe]]){
    const restored=pasteFeature(walls,[other],item,'new',true);
    assert.deepEqual(restored,item);
    assert.notEqual(restored,item);
    assert.throws(()=>pasteFeature(walls,[other,restored],item,'new',true),/already/);
    const copy=pasteFeature(walls,[other,restored],item,'new');
    assert.equal(copy.uid,'new');
    assert.notDeepEqual([copy.run,copy.gap],[restored.run,restored.gap]);
  }
});

test('restoring a measured opening preserves its identity, anchor and tape reference',()=>{
  const window={type:'feature',kind:'Window',wall:0,run:2640,span:604,anchorEnd:'end',
    anchorDistance:2756,positionSource:'measured offsets',tapeReading:{mm:2756}};
  const restored=pasteFeature(walls,[],window,'unused',true);
  assert.deepEqual(restored,window);
  assert.notEqual(restored.tapeReading,window.tapeReading);
  assert.throws(()=>pasteFeature(walls,[{...window,kind:'Door'}],window,'new',true),/overlaps/);
});

test('copy finds a free wall strip beyond the nearest sixteen projected edges',()=>{
  const source={...f,run:2200,gap:1000,span:500,width:400};
  const fill=(run,gap,span,width)=>({...f,uid:run+'-'+gap,kind:'Beam',drop:200,run,gap,span,width});
  const objects=[source,fill(0,1000,2200,400),fill(2700,1000,3300,400),fill(0,1400,6000,3000)];
  for(let y=400;y<1000;y+=30)objects.push(fill(0,y,6000,30));
  const copy=pasteFeature(walls,objects,source,'copy');
  assert.equal(copy.gap,0);
  assert.equal(copy.run,source.run);
  assert.throws(()=>pasteFeature(walls,[...objects,fill(0,0,6000,400)],source,'blocked'),/No space/);
});
