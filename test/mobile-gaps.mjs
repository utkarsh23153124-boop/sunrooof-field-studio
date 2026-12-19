import test from 'node:test';
import assert from 'node:assert/strict';
import {wallsFor,gapMovement,setWallGap} from '../model.js';
const walls=wallsFor([0,90,180,270].map((angle,i)=>({angle,rise:0,length:i%2?3000:4000})));
const box={type:'feature',kind:'Column',wall:0,run:400,span:600,width:200,gap:300,side:1,height:2700};
test('typed right and bottom gaps translate the same footprint without changing measured sizes',()=>{
 const next=setWallGap(walls,[],box,'Right',1000);
 assert.equal(next.run,2400);
 assert.equal(setWallGap(walls,[],next,'Bottom',500).gap,2300);
 assert.deepEqual([next.width,next.height,box.run],[200,2700,400]);
 assert.throws(()=>setWallGap(walls,[],box,'Top',2900),/opposite/);
});
test('a door slides along its wall and a full-span beam retains its end faces',()=>{
 const door={...box,kind:'Door'};
 assert.equal(setWallGap(walls,[],door,'Right',0).run,3400);
 assert.equal(gapMovement(door,walls[0],'Top'),null);
 const full={...box,kind:'Beam',fitWall:true,span:4000,run:0};
 assert.equal(gapMovement(full,walls[0],'Right'),null);
 assert.equal(setWallGap(walls,[],full,'Bottom',800).gap,2000);
});
