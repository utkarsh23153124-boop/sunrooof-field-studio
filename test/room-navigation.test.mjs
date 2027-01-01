import test from 'node:test';
import assert from 'node:assert/strict';
import {floorRouter,journey,wallFrame,pacing,pixelRatio} from '../room-navigation.js';
import {walkable} from '../room-inspect.js';
import {shape} from '../footprints.js';
import {detailLevels} from '../room-samples.js';

const p=(x,y)=>({x,y});
const box=(x,y,X,Y)=>[p(x,y),p(X,y),p(X,Y),p(x,Y)];
const rect=box(0,0,5000,4000);
function floor(points,obstacles=[]){
  const model={plan:{walls:shape(points).edges},items:obstacles.map(points=>({...shape(points),kind:'Column'}))};
  const router=floorRouter(model,points);
  function verify(from,to){
    const path=router.route(from,to);
    assert.ok(path,'expected a reachable destination');
    assert.deepEqual(path[0],from);
    assert.deepEqual(path.at(-1),to);
    const travel=journey(path,.15);
    for(let now=0;now<15000;now+=8){
      const frame=travel(now);
      assert.ok(walkable(model,frame));
      assert.ok(router.clearance(frame)>144,'camera grazed a wall');
      if(frame.done)return path;
    }
    assert.fail('walk did not finish');
  }
  return {model,router,verify};
}

test('tap route uses the direct segment, with no camera movement outside the room',()=>{
  const {router,verify}=floor(rect);
  assert.equal(verify(p(320,420),p(4760,3200)).length,2);
  for(const target of [p(-1,100),p(5000,1700),p(300,30),p(4900,2000),p(NaN,0)]){
    assert.equal(router.route(p(300,500),target),null);
  }
});
test('route navigates the notch in an L room in both winding directions',()=>{
  const L=[p(0,0),p(5000,0),p(5000,1800),p(1800,1800),p(1800,4500),p(0,4500)];
  for(const pts of [L,[...L].reverse()]){
    const {verify,router}=floor(pts);
    assert.ok(verify(p(4350,900),p(900,3800)).length>2);
    assert.equal(router.route(p(900,900),p(3000,3000)),null);
  }
});
test('walk cannot tunnel through a narrow partition, a column or a diagonal wall',()=>{
  const column=box(2000,1200,2900,2800);
  const {verify,router}=floor(rect,[column]);
  assert.ok(verify(p(400,1900),p(4600,1900)).length>2);
  assert.equal(router.route(p(400,1900),p(2500,2000)),null);
  for(const width of [1,35,240]){
    const {router}=floor(rect,[box(2500,0,2500+width,3890)]);
    assert.equal(router.route(p(600,2200),p(4500,2200)),null);
  }
  floor([p(0,0),p(4900,0),p(4800,1700),p(1600,2100),p(1100,4100),p(0,4100)])
    .verify(p(4000,850),p(620,3420));
});
test('an inward arc is checked as a curve rather than its chord',()=>{
  const {model,router,verify}=floor(rect);
  model.plan.walls[0].rise=1100;
  assert.equal(router.route(p(500,700),p(2500,500)),null);
  assert.ok(verify(p(450,650),p(4500,650)).length>2);
});
test('the same wall faces the same way in reversed plans and CAD left stays on screen left',()=>{
  const a=shape(rect).edges;
  const b=shape([rect[1],rect[0],rect[3],rect[2]]).edges;
  const first=wallFrame(a,0),second=wallFrame(b,0);
  assert.equal(first.wind,-second.wind);
  assert.ok(Math.abs(first.az-second.az)<1e-6);
  for(const edges of [a,b]){
    edges.forEach(({start,end},i)=>{
      const {x,y,az,wind}=wallFrame(edges,i),left=wind===1?start:end;
      assert.ok((left.x-x)*Math.cos(az)-(left.y-y)*Math.sin(az)<0);
    });
  }
});
test('camera step respects reduced motion, empty travel, stalls and the angle wrap',()=>{
  const path=[p(50,50),p(49,3000)];
  const move=journey(path,-Math.PI+.03);
  assert.ok(Math.abs(move(0).az+Math.PI)<.04);
  const midway=move(30000);
  assert.ok(midway.y<120&&Math.cos(midway.az)<-.98);
  assert.equal(journey(path,0,true)(0).done,true);
  assert.equal(journey(path,0,true)(0).y,3000);
  assert.equal(journey([path[0],path[0]],.75)(0).az,.75);
});
test('an early corner across the ±π seam does not reverse the camera mid-turn',()=>{
  const move=journey([p(100,100),p(99,175),p(136,3000)],0);
  let last=move(0);
  for(let ms=8;ms<1900;ms+=8){
    const step=move(ms);
    assert.ok(Math.abs(step.az-last.az)<.15);
    last=step;
  }
  assert.ok(last.done);
});
test('quality falls after sustained slow frames, recovers gradually and restores still detail',()=>{
  const sample=pacing();
  let now=0;
  assert.equal(sample(0),0);
  const frames=(n,ms)=>Array.from({length:n},()=>sample(now+=ms)).at(-1);
  assert.equal(frames(1,75),1);
  assert.equal(frames(11,16),1);
  assert.equal(frames(12,42),2);
  assert.equal(frames(12,49),3);
  assert.equal(frames(35,16),3);
  assert.equal(frames(1,16),2);
  assert.equal(frames(36,16),1);
  assert.equal(frames(12,260),2);
  assert.equal(frames(12,260),3);
  assert.equal(sample(null),0);
  for(const [w,h] of [[390,600],[1440,900],[3840,2160]]){
    const levels=[0,1,2,3].map(i=>pixelRatio(w,h,2,i));
    assert.ok(levels.every((n,i)=>n>0&&(!i||levels[i-1]>=n)));
    assert.ok(w*h*levels[3]**2<=420001);
    assert.ok(w*h*levels[0]**2<=1900001);
  }
});
test('detail changes keep UVs, cancel pending work on close and release old GPU textures',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const abort=new AbortController();
  let freed=0,draws=0;
  const map={image:'small',repeat:{x:.0005},userData:{refine:()=>'large'},dispose(){freed++;}};
  const detail=detailLevels([map],()=>draws++,abort.signal);
  detail.view(true);detail.view(false);t.mock.timers.tick(500);
  assert.equal(map.image,'small');
  detail.view(true);t.mock.timers.tick(200);
  assert.equal(map.image,'large');
  detail.view(false);t.mock.timers.tick(3100);
  assert.equal(map.image,'small');
  detail.full();assert.equal(map.image,'large');
  assert.equal(map.repeat.x,.0005);
  detail.view(false);abort.abort();t.mock.timers.tick(4000);
  assert.equal(map.image,'large');
  assert.equal(freed,3);assert.equal(draws,2);
});
