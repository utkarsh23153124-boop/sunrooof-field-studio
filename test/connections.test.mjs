import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {wallsFor,snapSiteRun,serviceStart,snapServiceEnd,inheritServiceHeight,dragDimensions,alignServiceStroke,
  drawnRoute,editSurveyGap,editableSurveyGap,outlineBounds,obstacleClearances,routePoint,routeLength} from '../model.js';
import {roomFile,openRoomFile} from '../handoff.js';

const steps=rectangleWalls(5000,5000),walls=wallsFor(steps);
const p=(x,y)=>({x,y});
const box=(kind,run=3200,gap=800,span=600,width=800)=>({type:'feature',kind,wall:0,run,gap,span,width,side:1});
const base={type:'feature',kind:'ACPipe',wall:0,route:{width:100,start:p(0,2000)}};
const legs=[{uid:'a',angle:0,value:1000},{uid:'b',angle:270,value:700},{uid:'c',angle:0,value:2000}];

test('two ends resolve a beam from the wall to the face, not the centre',()=>{
  for(const kind of ['Column','Beam']){
    const target=box(kind);
    const s=snapSiteRun(walls,[target],'Beam',p(5,1200),p(3210,1190),300,100);
    assert.equal(s.a.x,0);assert.equal(s.a.y,s.b.y);assert.equal(s.b.x,3200);
    assert.deepEqual(s.contacts,[target]);
  }
  for(const target of [box('AC'),box('Beam',3200,1150,500,100),{...box('Column'),shape:'round'}])
    assert.equal(snapSiteRun(walls,[target],'Beam',p(5,1200),p(3210,1190),300,100).contacts.length,0);
  assert.equal(snapSiteRun(walls,[box('Beam')],'Beam',p(5,1200),p(3210,1190),300,0).contacts.length,0);
});

test('two bends retain the measured edge and use the exact AC, grille or pipe face',()=>{
  for(const [kind,target] of [['ACPipe','AC'],['Duct','Grille'],['Pipe','Pipe']]){
    const object=box(target),start={...base,kind};
    const leg=snapServiceEnd(start,legs,walls,[object],p(3239,1200),100);
    assert.equal(leg.contact,object);assert.equal(leg.value,2100);
    const route=drawnRoute(start,[...legs.slice(0,2),leg],walls).at(-1).route;
    assert.deepEqual(routePoint(route,routeLength(route)),p(3200,1200));
    assert.equal(snapServiceEnd(start,legs,walls,[object],p(5019,1200),100).toWall,true);
    assert.equal(snapServiceEnd(start,legs,walls,[object],p(3700,1200),100),null);
  }
  const source=box('ACPipe',100,500,150,100);
  assert.deepEqual(serviceStart(walls,[source],'ACPipe',100,p(264,560),0,30).start,p(250,550));
  const align=(y,t)=>alignServiceStroke(walls,[source],'ACPipe',100,p(1200,y),p(264,560),180,t);
  assert.deepEqual(align(570,35).start,p(1200,550));
  assert.equal(align(930,35),null);
  assert.equal(align(570,0),null);
});

test('when both are in touch range the closer of the wall and a duct wins',()=>{
  const duct=box('Duct',4800,850,200,750);
  assert.equal(snapServiceEnd(base,legs,walls,[duct],p(4810,1200),350).contact,duct);
  assert.equal(snapServiceEnd(base,legs,walls,[duct],p(4990,1200),350).toWall,true);
  const column=box('Column',4800,850,200,750);
  for(const reverse of [false,true]){
    const points=[p(10,1150),p(4810,1150)];
    const hit=snapSiteRun(walls,[column],'Beam',...(reverse?points.reverse():points),100,350);
    assert.equal(hit.contacts[0],column);
    assert.deepEqual(hit.attached,[3]);
    assert.equal((reverse?hit.a:hit.b).x,4800);
  }
});

test('only compatible heights transfer and a measured override always wins',()=>{
  const other={...box('ACPipe'),drop:260};
  assert.deepEqual(inheritServiceHeight(base,[other]).heightReading,{from:'slab',mm:260});
  for(const contact of [{...other,kind:'AC'},{...other,localSlab:3000},{...other,heightReading:{from:'beam',mm:300}}])
    assert.equal(inheritServiceHeight(base,[contact]),base);
  assert.equal(inheritServiceHeight(base,[other,{...other,drop:250}]),base);
  assert.equal(inheritServiceHeight({...base,drop:150},[other]).drop,150);
});

test('saved beam moves by one edge reading, recuts wall ends and survives room import',()=>{
  const outline=[p(0,1300),p(5000,1300),p(5000,1000),p(0,1000)];
  const f={...box('Beam'),outline,...outlineBounds(outline),freeRun:true,gap:0};
  assert.equal(editableSurveyGap(walls,f,'Left'),false);
  const [moved]=editSurveyGap(walls,[f],f,'Top',1500);
  const reopened=openRoomFile(roomFile('Beam',[...steps,moved])).actions.at(-1);
  const gaps=obstacleClearances(walls,[],reopened).gaps;
  assert.deepEqual(Object.fromEntries(gaps.map(g=>[g.side,Math.round(g.mm)])),{Left:0,Right:0,Top:1500,Bottom:3200});
  assert.throws(()=>editSurveyGap(walls,[f],f,'Bottom',4900));
  assert.equal(f.outline[0].y,1300);
});

test('one gap moves a bent route together and rejects out of bounds edits atomically',()=>{
  const chain=drawnRoute(base,legs,walls),last=chain.at(-1);
  const updated=editSurveyGap(walls,chain,last,'Top',1450);
  assert.equal(updated[0].route.start.y,2300);
  for(let i=1;i<updated.length;i++){
    const prev=updated[i-1].route;
    assert.deepEqual(updated[i].route.start,routePoint(prev,routeLength(prev)));
  }
  assert.throws(()=>editSurveyGap(walls,chain,last,'Top',4700));
  assert.equal(chain[0].route.start.y,2000);
});

test('drag sizing works in object coordinates, keeps round diameters and limits openings',()=>{
  assert.deepEqual(dragDimensions(walls[0],{...box('Column'),rotation:90},-100,40),{span:640,width:900});
  assert.deepEqual(dragDimensions(walls[0],{...box('Column'),shape:'round',width:600},20,0),{span:620,width:620});
  assert.deepEqual(dragDimensions(walls[0],box('Door'),3000,0),{span:1800});
  assert.equal(dragDimensions(walls[0],box('Column'),-700,0),null);
});
