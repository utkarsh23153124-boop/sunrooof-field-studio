import test from 'node:test';
import assert from 'node:assert/strict';
import {projection,project,inverse} from '../room-photo.js';
import {faces} from '../room-tour.js';
import {proposalImage} from '../api/proposals.js';

const corners=[{x:.1,y:.2},{x:.8,y:.1},{x:.95,y:.64},{x:.28,y:.95}];
const near=(a,b)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-10);

test('Site photo preserves four corners and recovers positions after each quarter turn',()=>{
  for(let i=0;i<4;i++){
    const points=corners.slice(i).concat(corners.slice(0,i)),m=projection(points);
    [[0,0],[1,0],[1,1],[0,1]].forEach(([x,y],k)=>near(project(m,x,y),points[k]));
    for(const [x,y] of [[.12,.46],[.5,.5],[.98,.38]]){
      const p=project(m,x,y);
      near(project(inverse(m),p.x,p.y),{x,y});
    }
  }
});

test('Site photo rejects crossing, concave and collapsed corners',()=>{
  const [a,b,c,d]=corners;
  for(const points of [[a,b,d,c],[a,b,{x:.4,y:.4},d],[a,a,c,d]])assert.equal(projection(points),null);
});

test('Panorama covers all six directions and each view has perpendicular up',()=>{
  assert.equal(faces.length,6);
  assert.equal(new Set(faces.map(([v])=>v.join())).size,6);
  for(const [dir,up] of faces){
    assert.equal(Math.hypot(...dir),1);
    assert.equal(Math.hypot(...up),1);
    assert.equal(dir.reduce((sum,n,i)=>sum+n*up[i],0),0);
  }
});

test('Proposal accepts an optional bounded JPEG panorama and keeps old still-only rooms',()=>{
  const jpeg='data:image/jpeg;base64,/9j/AA==';
  assert.deepEqual(proposalImage('A',jpeg),{name:'A',after:jpeg});
  assert.deepEqual(proposalImage('A',jpeg,jpeg),{name:'A',after:jpeg,panorama:jpeg});
  for(const malformed of [null,'https://example.org/room.jpg',jpeg+'!',jpeg+'a'.repeat(720000)]){
    assert.throws(()=>proposalImage('A',jpeg,malformed));
  }
  assert.throws(()=>proposalImage('A','',jpeg));
});

test('Client daylight previews accept only bounded, complete JPEG pairs and valid starting states',()=>{
  const jpeg='data:image/jpeg;base64,/9j/AA==';
  const frames=Array(8).fill(jpeg),base={frames,index:2,open:false};
  for(const view of [base,{frames:frames.concat(frames),index:0,open:true}]){
    assert.deepEqual(proposalImage('Room',jpeg,undefined,{...view,privateNotes:'omit'}).daylight,view);
  }
  for(const bad of [null,{}, {...base,index:4},{...base,index:.2},{...base,open:true},{...base,open:0},
    {...base,frames:frames.slice(1)},{...base,frames:['bad',...frames.slice(1)]},
    {...base,frames:Array(8).fill(jpeg+'x'.repeat(120000))}]){
    assert.throws(()=>proposalImage('Room',jpeg,undefined,bad));
  }
});
