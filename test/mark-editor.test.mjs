import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragMark,markError,markHit} from '../marked-areas.js';
import {measuredFrame,readPostSelection,checkExact} from '../placement.js';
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
