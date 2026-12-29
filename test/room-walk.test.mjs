import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry} from '../model.js';
import {inspectRoom} from '../room-inspect.js';
import {stickVector,floorMotion,walkInput} from '../room-walk.js';

const room=(objects=[])=>inspectRoom(geometry(rectangleWalls(4500,4100),objects,3100),objects,3100);
test('Joystick has a quiet centre, proportional speed and bounded diagonals',()=>{
  assert.deepEqual(stickVector(.04,.02),[0,0]);
  const [x,y]=stickVector(10,-10);
  assert.ok(Math.abs(Math.hypot(x,y)-1)<1e-8&&x>0&&y<0);
  assert.ok(stickVector(0,.5)[1]<.5&&stickVector(0,.5)[1]>.4);
});
test('Walking follows yaw at fixed eye height and slides along room boundaries',()=>{
  const move=floorMotion(room()),eye={x:2400,y:1550,z:2100};
  move(eye,Math.PI/2,0,400);
  assert.ok(Math.abs(eye.x-2000)<.01&&eye.z===2100);
  move(eye,0,700,3000);
  assert.ok(Math.abs(eye.x-2700)<.01&&Math.abs(eye.z-145)<.01);
  assert.equal(eye.y,1550);
});
test('A thin partition cannot be crossed in one long step',()=>{
  const move=floorMotion(room([{kind:'Partition',type:'feature',wall:0,run:500,span:1800,width:60,gap:500,side:1,height:3100}]));
  const eye={x:900,y:1550,z:2100};
  move(eye,0,0,1800);
  assert.ok(Math.abs(eye.z-705)<.01);
});
test('Held keys move continuously, speed is independent of refresh rate, blur cancels movement',()=>{
  const simulate=hz=>{
    const handlers={},stick={querySelector:()=>({style:{}}),classList:{remove(){}}};
    const input=walkInput({querySelector:()=>stick},(_,event,fn)=>handlers[event]=fn,()=>true,()=>{});
    const key=code=>handlers.keydown({code,target:{closest:()=>null},preventDefault(){}});
    key('KeyW');key('KeyD');
    let length=0;
    const move=(a,b)=>{assert.equal(a,b);length+=Math.hypot(a,b);};
    for(let i=1;i<=hz;i++)input.step(i*1000/hz,move);
    handlers.blur();assert.equal(input.step(1010,move),false);
    return length;
  };
  const old=globalThis.window,doc=globalThis.document;
  try{
    globalThis.window={};globalThis.document={};
    const a=simulate(60),b=simulate(120);
    assert.ok(a>1200&&a<1400&&Math.abs(a-b)<25);
  }finally{
    if(old===undefined)delete globalThis.window;else globalThis.window=old;
    if(doc===undefined)delete globalThis.document;else globalThis.document=doc;
  }
});
