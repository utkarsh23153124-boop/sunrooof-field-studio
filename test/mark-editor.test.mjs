import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragMark,markError,markHit,translatedMarks} from '../marked-areas.js';
import {readFileSync} from 'node:fs';
import * as engine from '../planner/src/engine.js';
import {measuredFrame,readPostSelection,checkExact,previewLayouts,refitMarkedArea,insideMark} from '../placement.js';
import {rectangleWalls} from '../curves.js';

const room={L:6200,W:5000},box={x:500,y:750,w:2500,h:3000};
const ends=r=>[r.x,r.y,r.x+r.w,r.y+r.h];
test('every resize handle moves only its own sides, without mutating the original',()=>{
  for(const handle of ['nw','n','ne','e','se','s','sw','w']){
    const b=dragMark(room,box,handle,125,-250);
    assert.deepEqual(ends(b),[handle.includes('w')?625:500,handle.includes('n')?500:750,
      handle.includes('e')?3125:3000,handle.includes('s')?3500:3750],handle);
  }
  assert.deepEqual(ends(box),[500,750,3000,3750]);
});
test('drag limits preserve dimensions and stop handles crossing their opposite edge',()=>{
  assert.deepEqual(dragMark(room,box,'move',-800,5000),{...box,x:0,y:2000});
  assert.deepEqual(ends(dragMark(room,box,'se',9999,9999)),[500,750,6200,5000]);
  assert.deepEqual(ends(dragMark(room,box,'nw',9999,9999)),[2999,3749,3000,3750]);
  const fractional={...box,x:304.8,w:1524.25};
  const out=dragMark(room,fractional,'w',-90,0);
  assert.equal(out.x+out.w,fractional.x+fractional.w);
});
test('touch targets scale in screen pixels and choose the nearest grip even on a tiny mark',()=>{
  for(const scale of [.05,.1,.45]){
    const p={x:box.x+box.w+15/scale,y:box.y+box.h/2};
    assert.deepEqual(markHit([box],0,p,scale,true),{index:0,handle:'e'});
    assert.equal(markHit([box],0,p,scale,false),null);
    assert.equal(markHit([box],0,{x:1550,y:2100},scale,true).handle,'move');
  }
  assert.equal(markHit([{x:0,y:0,w:100,h:100}],0,{x:95,y:95},.04,true).handle,'se');
  assert.deepEqual(markHit([box,{...box,x:3500}],0,{x:4500,y:2000},.05,true),{index:1,handle:'move'});
});
test('typing or dragging permits touching marks and rejects overlaps and invalid measurements',()=>{
  const marks=[box,{...box,x:3000}];
  assert.equal(markError(room,marks,0,box),'');
  assert.match(markError(room,marks,0,{...box,x:501}),/Area 2/);
  for(const patch of [{y:-1},{w:5701},{x:NaN},{h:0},{h:Infinity}]){
    assert.ok(markError(room,marks,0,{...box,...patch}));
  }
});
test('adjusted recommendations replay as exact products while retaining all area constraints',()=>{
  const frame=measuredFrame(rectangleWalls(6200,5000),[],{slab:3200});
  const catalog={designs:[{code:'MI',colours:[{code:'WH'}]}]};
  const p={x:600,y:800,w:1900,h:2500,code:'A',rotated:false,family:'MI',finish:'WH'};
  const file={format:'sunrooof-measured-post-v1',units:'mm',mode:'marked',adjusted:true,regions:[box],
    placements:[p],underBeams:false,referenceWall:0};
  const replay=readPostSelection(file,frame,catalog,false);
  assert.deepEqual(replay.adjusted,[p]);assert.deepEqual(replay.regions,[box]);
  const issues=x=>checkExact({...frame,regions:replay.regions},[{...p,x}],{wallGap:152.4},3200,315).issues;
  assert.deepEqual(issues(500),[]);assert.ok(issues(499).length);
  assert.throws(()=>readPostSelection({...file,adjusted:'yes'},frame,catalog,false));
});

test('exact wall gaps carry a marked layout without moving another area',()=>{
  const other={...box,x:3450},frame={room,regions:[box,other]};
  const a={x:800,y:850,w:900,h:2000},b={...a,x:3600};
  const next=translatedMarks(frame,[a,b],[{...a,x:915.5,y:1200},b]);
  assert.deepEqual(next.regions,[{...box,x:615.5,y:1100},other]);
  assert.equal(next.error,undefined);
  assert.match(translatedMarks(frame,[a,b],[{...a,x:1600},b]).error,/Overlap with Area 2/);
  assert.deepEqual(ends(box),[500,750,3000,3750]);
});
test('a mark follows a group, stays inside the room and stays fixed for independent edits',()=>{
  const frame={room,regions:[box]},a={x:630,y:900,w:900,h:1400},b={...a,x:1700};
  const move=u=>({...u,x:u.x-600,y:u.y+300});
  assert.deepEqual(translatedMarks(frame,[a,b],[move(a),move(b)]).regions,[{...box,x:0,y:1050}]);
  assert.deepEqual(translatedMarks(frame,[a,b],[{...a,x:650},b]).regions,[box]);
  assert.deepEqual(translatedMarks(frame,[a],[{...a,w:a.h,h:a.w}]).regions,[box]);
});


test('shrinking the top right grip refits two Green GR4C frames at each intermediate size',()=>{
  const data=name=>JSON.parse(readFileSync(new URL('../planner/data/'+name+'.json',import.meta.url)));
  const catalog=data('catalog'),rules=data('rules');
  const green=catalog.designs.find(d=>d.code==='GR');
  const beam={type:'feature',kind:'Beam',wall:2,side:1,run:0,width:300,gap:0,span:6000,drop:640};
  const columns=[0,5600].map(run=>({...beam,kind:'Column',run,width:400,span:400,height:10000}));
  const original={x:1500,y:620,w:3798,h:3797};
  const frame=measuredFrame(rectangleWalls(6000,5000),[beam,...columns],{slab:10000});
  const finish=green.colours[0].code;
  frame.colours={GR:finish};
  const options=b=>previewLayouts({...frame,regions:[b]},catalog,rules,engine).options;
  const pair=options(original).find(o=>o.units.length===2&&o.units.every(u=>u.code==='GR4C'));
  assert.ok(pair);
  const frames=pair.units.map(u=>({...u,family:'GR',finish}));
  for(const [w,h] of [[2759,3820],[2077,3647],[1570,3470]]){
    const b=dragMark(frame.room,original,'ne',w-original.w,original.h-h);
    const check=list=>checkExact({...frame,regions:[b]},list,engine.params(rules),10000,green.installationDrop);
    const next=refitMarkedArea(frames,original,options(b),check);
    assert.ok(next?.length,'Green fit at '+w+' × '+h);
    assert.ok(next.every(u=>insideMark(u,b)&&u.family==='GR'&&u.finish===finish));
    assert.deepEqual(check(next).issues,[]);
  }
});
