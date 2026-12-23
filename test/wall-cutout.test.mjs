import test from 'node:test';
import assert from 'node:assert/strict';
import {addFeature,geometry,exportDxf,levels,snapPlacement,footprint,sketchFootprint} from '../model.js';
import {rectangleWalls} from '../curves.js';
import {openRoomFile,roomFile,reviewRoom,sharedOpenings} from '../handoff.js';
import {hindi} from '../field-language.js';
import {wallWinding,openingSymbols} from '../openings.js';
import {wallGraphic} from '../cad.js';
import {measuredFrame} from '../placement.js';
import {lessonFor} from '../measurement-lessons.js';

const room=rectangleWalls(6200,5000);
const site={type:'survey',site:'Test',slab:3180};
const cut={type:'feature',kind:'WallCutout',wall:0,run:425,span:1150,height:600,topDrop:250,positionSource:'measured offsets'};
const scene=geometry(room,[cut],site.slab);
const {walls}=scene;

test('a cutout is a measured wall opening, not another wall or ceiling obstacle',()=>{
  assert.equal(walls.length,4);
  assert.deepEqual(scene.paths.filter(p=>p.wallIndex===0).map(p=>p.points.map(q=>q.x)),[[0,425],[1575,6200]]);
  const frame=measuredFrame(room,[cut],site);
  assert.equal(frame.openings.length,1);
  assert.equal(frame.obstacles.length,0);
  assert.equal(frame.openings[0].length,1150);
  for(const kind of ['Door','Window','Opening','WallCutout'])
    assert.throws(()=>addFeature(walls,[cut],{...cut,kind,run:1500}),/overlaps/);
  assert.doesNotThrow(()=>addFeature(walls,[cut],{...cut,run:1575}));
  assert.throws(()=>addFeature(walls,[],{...cut,run:5100}),/fit/);
  assert.equal(sketchFootprint(walls,[],'WallCutout',{x:200,y:0},{x:900,y:0}).span,700);
});
test('cutout keeps the measured top drop when the room height changes and allows zero drop',()=>{
  assert.match(levels(cut,site.slab),/Floor to bottom 2330 mm/);
  assert.match(levels(cut,3300),/Floor to bottom 2450 mm/);
  for(const v of [{height:0},{topDrop:-1},{topDrop:NaN}])
    assert.throws(()=>addFeature(walls,[],{...cut,...v}));
  const issues=f=>reviewRoom(walls,[{...cut,...f}],site).filter(i=>i.index===0&&i.target==='object');
  assert.deepEqual(issues({topDrop:0}),[]);
  assert.deepEqual(issues({topDrop:2580}),[]);
  assert.ok(issues({topDrop:2581}).some(i=>i.blocking&&i.field==='topDrop'));
  for(const key of ['topDrop','height'])assert.ok(issues({[key]:null}).some(i=>i.blocking&&i.missing.some(m=>m.field===key)));
  assert.equal(lessonFor({id:'new_topDrop',label:'Slab to top of cutout'}),'spacing');
});
test('cutout survives handoff, changes the shared-wall signature and exports dimensions with hatch lines',()=>{
  const raw=roomFile('test',[site,...room,cut]);
  assert.equal(JSON.parse(raw).version,12);
  assert.deepEqual(openRoomFile(raw).actions.at(-1),cut);
  assert.notEqual(sharedOpenings([cut],0),sharedOpenings([{...cut,topDrop:0}],0));
  const dxf=exportDxf(scene);
  assert.match(dxf,/WC1 +WALL CUTOUT +1150 x 600/);
  assert.match(dxf,/SLAB TO TOP 250/);
  assert.ok((dxf.match(/\nField_WallCutout\n/g)||[]).length>8);
});
for(const sign of [-1,1])test('hatch and outer line stay outside the measured room for winding '+sign,()=>{
  const steps=[[6200,0],[8027,90*sign],[6200,180]].map(([length,angle])=>({type:'wall',length,angle,rise:0}));
  const {walls,paths,notes}=geometry(steps,[cut],3913);
  for(const pitch of [2,55,180]){
    const strokes=openingSymbols(walls,notes,pitch);
    assert.ok(strokes.some(({points:[a,b]})=>a.x!==b.x&&a.y!==b.y));
    for(const p of strokes.flatMap(s=>s.points)){
      assert.ok(p.x>=425&&p.x<=1575);
      assert.ok(p.y*sign<=0&&p.y*sign>=-pitch);
    }
    const graphic=wallGraphic(paths,walls,sign,pitch);
    assert.ok(graphic.lines.some(([a,b])=>Math.abs(a.y*sign-8027-pitch)<1e-6&&Math.abs(b.y*sign-8027-pitch)<1e-6));
  }
  const f={type:'feature',kind:'SunkenSlab',span:3651,width:5130,drop:80,run:0,wall:2,side:sign,gap:18};
  const result=snapPlacement(walls,[],f,50).feature;
  assert.equal(result.gap,0);
  assert.ok(Math.abs(footprint(walls[2],result)[0].y*sign-8027)<1e-6);
});

test('single wall keeps the slab on the measured face and hatch on the other side',()=>{
  for(const angle of [0,31,90,123,180])for(const side of [-1,1]){
    const slab={type:'feature',kind:'SunkenSlab',span:3651,width:850,drop:80,run:2000,wall:0,side,gap:0};
    const {walls,notes,paths}=geometry([{type:'wall',length:6200,rise:0,angle}],[cut,slab],3913);
    const sign=wallWinding(walls,notes);
    assert.equal(sign,side);
    const {end,length}=walls[0];
    const offset=p=>side*(end.x*p.y-end.y*p.x)/length;
    const footprintPoints=footprint(walls[0],slab);
    assert.ok(Math.abs(offset(footprintPoints[0]))<1e-6);
    assert.ok(Math.abs(offset(footprintPoints[2])-850)<1e-6);
    const ink=[...openingSymbols(walls,notes,55).map(s=>s.points),...wallGraphic(paths,walls,sign,55).lines];
    assert.ok(ink.flat().every(p=>offset(p)<=1e-6&&offset(p)>=-55-1e-6));
    assert.ok(ink.flat().some(p=>Math.abs(offset(p)+55)<1e-6));
  }
});
test('once the room turns a corner the wall order sets the inside face',()=>{
  const notes=[{feature:{kind:'Beam',width:200,side:-1}}];
  assert.equal(wallWinding(walls.slice(0,1),notes),-1);
  assert.equal(wallWinding(walls.slice(0,2),notes),1);
  assert.equal(wallWinding(walls,notes),1);
});
test('opening anchors and gap labels use Hindi in all four directions',()=>{
  assert.equal(hindi('Centre on W12'),'W12 के बीच में');
  for(const label of ['Left gap','Right gap','Top gap','Bottom gap','At Left ←','At Right →','At Up ↑','At Down ↓'])
    assert.doesNotMatch(hindi(label),/[a-z]/i);
});
