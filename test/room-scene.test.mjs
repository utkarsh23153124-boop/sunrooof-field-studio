import test from 'node:test';
import assert from 'node:assert/strict';
import {openingView,plasterRuns,wallMitre,wallPlasterGeometry,windowProfile} from '../room-scene.js';
import {pipeAxis} from '../room-preview.js';
import {distance,footprint,routeFootprint} from '../model.js';

const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
for(const angle of [0,90,180,270,33.3])for(const turn of [0,1,-1]){
  test('3D pipe matches plan · wall '+angle+'°, turn '+turn,()=>{
    const wall={angle,start:{x:3905,y:-3150}};
    const route={start:{x:412,y:320},angle:25,width:60,length:1300,turn,radius:120};
    const feature={route,outline:routeFootprint(route)};
    const points=footprint(wall,feature);
    const axis=pipeAxis(wall,{feature,points});
    assert.ok(distance(axis[0],mid(points[0],points[3]))<1e-6);
    assert.ok(distance(axis.at(-1),mid(points[1],points[2]))<1e-6);
    if(turn){
      const chord=distance(axis[0],axis.at(-1));
      assert.ok(Math.abs(chord-150*Math.SQRT2)<1e-6);
      assert.ok(Math.abs(distance(axis[10],mid(axis[0],axis.at(-1)))-150*(1-Math.SQRT1_2))<1e-6);
    }
  });
}
test('Manual pipes already use world coordinates',()=>{
  const wall={angle:270,start:{x:3500,y:5000}};
  const feature={width:170,span:1430,run:3292,rotation:90,gap:0,side:-1};
  const points=footprint(wall,feature);
  const axis=pipeAxis(wall,{feature,points});
  assert.equal(distance(...axis),1430);
  assert.equal(distance(points[0],axis[0]),85);
});


test('3D plaster is continuous above doors and on both sides of a window sill',()=>{
  const wall=6000,slab=5000;
  // A small window followed by a tall door on the same wall.
  const pieces=[[0,1700,0,slab],[1700,2240,0,1850],[1700,2240,2500,slab],
    [2240,3820,0,slab],[3820,4710,3400,slab],[4710,wall,0,slab]];
  for(const [from,to,lo,hi] of pieces){
    const geo=wallPlasterGeometry(from,to,lo,hi,wall,slab);
    const {position,uv}=geo.attributes;
    for(let i=0;i<position.count;i++){
      const x=from+(position.getX(i)+.5)*(to-from);
      const y=lo+(position.getY(i)+.5)*(hi-lo);
      assert.ok(Math.abs(uv.getX(i)*wall-x)<.001);
      assert.ok(Math.abs(uv.getY(i)*slab-y)<.001);
    }
    geo.dispose();
  }
});

test('notched walls meet behind the room face with either plan winding',()=>{
  const a={x:2500,y:-3000},b={x:2500,y:0},c={x:0,y:0};
  assert.equal(wallMitre(a,b,c,-1),120);
  assert.equal(wallMitre(c,b,a,1),120);
  assert.equal(wallMitre(a,b,c,1),0);
  assert.equal(wallMitre(a,b,{x:2500,y:90},-1),0);
  const angled=wallMitre(a,b,{x:2400,y:100},-1);
  assert.ok(Math.abs(angled-120*Math.tan(Math.PI/8))<1e-6);
});

test('wall returns cannot cover adjacent plaster or shift the opening and its UVs',()=>{
  for(const [width,left,right] of [[1000,120,0],[3000,0,120],[50,120,120],[15,0,120]]){
    const geo=wallPlasterGeometry(500,500+width,0,6000,4000,6000,left,right);
    const {position,uv,normal}=geo.attributes;
    const back=new Set();
    for(let i=0;i<position.count;i++){
      const x=position.getX(i);
      if(position.getZ(i)>0){
        assert.equal(Math.abs(x),.5);
        assert.ok(Math.abs(uv.getX(i)*4000-500-(x+.5)*width)<.001);
      }else back.add(x);
      assert.ok(Number.isFinite(normal.getX(i)));
    }
    const [start,end]=[...back].sort((a,b)=>a-b);
    assert.equal(back.size,2);
    assert.ok(start<end);
    assert.equal(start>-.5,left>0);
    assert.equal(end<.5,right>0);
    if(width>left+right){
      assert.ok(Math.abs((start+.5)*width-left)<.001);
      assert.ok(Math.abs((.5-end)*width-right)<.001);
    }
    geo.dispose();
  }
});

test('Kitchen W4 and W5 share plaster even when the survey starts between them',()=>{
  const pts=[[0,0],[0,3372],[2726,3372],[2726,0],[741,0]].map(([x,y])=>({x,y}));
  const walls=pts.map((start,i)=>({start,end:pts[(i+1)%pts.length]}));
  for(const list of [walls,[walls[4],...walls.slice(0,4)]]){
    const parts=plasterRuns(list);
    const [a,b]=walls.slice(3).map(w=>parts.find(p=>p.wall===w));
    assert.equal(a.run,b.run);
    assert.equal(a.run.length,2726);
    assert.equal(a.offset,0);
    assert.equal(b.offset,1985);
    assert.notEqual(b.run,parts.find(p=>p.wall===walls[0]).run);
    assert.deepEqual(parts.map(p=>p.wall),list);
  }
});

test('Corner composition stays centred across the angle seam and ignores openings behind it',()=>{
  const eye={x:0,z:0},focus={x:0,z:3000};
  const front={points:[{x:-1500,y:3000},{x:1500,y:3000}]};
  const back={points:[{x:0,y:-500},{x:600,y:-500}]};
  const shot=openingView(eye,focus,[front,back]);
  assert.ok(Math.abs(shot.az-Math.PI)<1e-8);
  assert.ok(Math.abs(shot.half-Math.atan(.5))<1e-8);
  assert.deepEqual(shot,openingView(eye,focus,[front]));
  assert.equal(openingView(eye,focus,[back]).score,0);
  assert.ok(openingView(eye,focus,[{points:[{x:1200,y:2000},{x:1500,y:2000}]}]).az>Math.PI);
});

test('3D window profiles fit the surveyed opening across standard and small sizes',()=>{
  for(const [style,count] of [['plain',1],['panel',3],['french',2],['sliding',2],[undefined,1]]){
    for(const [width,height] of [[604,1495],[2640,1780],[190,80],[37,39]]){
      const p=windowProfile(style,width,height);
      assert.equal(p.count,count);
      assert.ok(Math.abs(2*p.inset+p.step*count-width)<1e-7);
      assert.ok(p.step>62*p.scale);
      assert.ok(height-2*p.inset>62*p.scale);
    }
  }
});
