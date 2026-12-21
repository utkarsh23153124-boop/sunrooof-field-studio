import test from 'node:test';
import assert from 'node:assert/strict';
import {panBy,viewBoxFor,screenScale,readableAngle,viewSide,viewOrder} from '../plan-view.js';

const angles=[0,90,180,270];
test('turning swaps fitted bounds around the panned centre and keeps zoom',()=>{
  const camera={x:3100,y:2500,width:6200,height:5000};
  for(const angle of angles){
    const {cx,cy,box}=viewBoxFor(camera,{x:200,y:-150},2,angle);
    assert.deepEqual([cx,cy],[3300,2350]);
    assert.deepEqual(box,angle%180?[2050,800,2500,3100]:[1750,1100,3100,2500]);
  }
});
test('screen motion maps back to the survey axes without reversing scale',()=>{
  const start={x:10,y:40};
  assert.deepEqual(angles.map(a=>panBy(start,3,7,a)),[
    {x:13,y:47},{x:17,y:37},{x:7,y:33},{x:3,y:43}
  ]);
  for(const [a,b] of [[0,.4],[-.4,0],[0,-.4],[.4,0]])assert.equal(screenScale({a,b}),.4);
});
test('four turns preserve the wall reference of each visual gap',()=>{
  const sides=['Left','Right','Top','Bottom'];
  for(const a of angles)for(const s of sides){
    const visible=viewSide(s,a);
    assert.equal(visible,sides[viewOrder(s,a)]);
    assert.equal(viewSide(visible,360-a),s);
  }
  assert.equal(viewSide('Left',90),'Top');
  assert.equal(viewSide('Bottom',90),'Left');
});
test('dimension text never reads upside down on slanted or square rooms',()=>{
  for(const a of angles)for(const line of [-135,-90,-15,0,23,90,160,180,270]){
    const text=readableAngle(line,a);
    const screen=(text+a+540)%360-180;
    assert.ok(screen>=-90&&screen<90);
    assert.equal((text-line)%180,0);
  }
});
