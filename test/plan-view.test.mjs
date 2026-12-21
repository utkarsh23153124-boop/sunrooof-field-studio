import test from 'node:test';
import assert from 'node:assert/strict';
import {viewPose,changeView,screenAngle,roomAngle,labelTransform,panBy,viewBoxFor,screenScale,readableAngle,viewSide,viewOrder} from '../plan-view.js';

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
  assert.deepEqual(angles.map(a=>panBy(start,3,7,viewPose(a))),[
    {x:13,y:47},{x:17,y:37},{x:7,y:33},{x:3,y:43}
  ]);
  for(const [a,b] of [[0,.4],[-.4,0],[0,-.4],[.4,0]])assert.equal(screenScale({a,b}),.4);
});
test('four turns preserve the wall reference of each visual gap',()=>{
  const sides=['Left','Right','Top','Bottom'];
  for(const a of angles)for(const s of sides){
    const visible=viewSide(s,viewPose(a));
    assert.equal(visible,sides[viewOrder(s,viewPose(a))]);
    assert.equal(viewSide(visible,viewPose(360-a)),s);
  }
  assert.equal(viewSide('Left',viewPose(90)),'Top');
  assert.equal(viewSide('Bottom',viewPose(90)),'Left');
});
test('dimension text never reads upside down on slanted or square rooms',()=>{
  for(const a of angles)for(const line of [-135,-90,-15,0,23,90,160,180,270]){
    const text=readableAngle(line,viewPose(a));
    const screen=(text+a+540)%360-180;
    assert.ok(screen>=-90&&screen<90);
    assert.equal((text-line)%180,0);
  }
});

const poses=angles.flatMap(a=>[false,true].flatMap(x=>[false,true].map(y=>viewPose(a,x,y))));
test('flipping swaps only the requested screen sides, including after rotation',()=>{
  for(const pose of poses){
    for(const [action,map] of [['horizontal',{Left:'Right',Right:'Left'}],['vertical',{Top:'Bottom',Bottom:'Top'}]]){
      const next=changeView(pose,action);
      for(const side of ['Left','Right','Top','Bottom']){
        const before=viewSide(side,pose);
        assert.equal(viewSide(side,next),map[before]||before);
      }
      assert.deepEqual(changeView(next,action),pose);
    }
    const turned=changeView(pose,'rotate');
    assert.equal(screenAngle(0,turned),(screenAngle(0,pose)+90)%360);
    assert.deepEqual(changeView(turned,'reverse'),pose);
  }
});
test('pan and custom wall directions map back to the same measured axes in every view',()=>{
  for(const pose of poses){
    const p=panBy({x:0,y:0},3,7,pose);
    let {x,y}=p;
    for(let i=0;i<pose.rotation;i+=90)[x,y]=[-y,x];
    assert.deepEqual([pose.flipX?-x:x,pose.flipY?-y:y],[3,7]);
    for(const a of [0,23.5,90,177,270,355])assert.equal(roomAngle(screenAngle(a,pose),pose),a);
  }
});
test('labels remain readable on mirrored walls, beams and tilted layout frames',()=>{
  for(const pose of poses)for(const line of [-90,0,30,90,180])for(const parent of [0,21,90,180]){
    const angle=readableAngle(line,pose,parent);
    const screen=screenAngle(angle+parent,pose);
    assert.ok(screen<90||screen>=270);
    assert.equal(labelTransform(line,pose,parent).includes('scale(1 -1)'),pose.flipX!==pose.flipY);
  }
});
