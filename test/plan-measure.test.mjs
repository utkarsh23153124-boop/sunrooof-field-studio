import test from 'node:test';
import assert from 'node:assert/strict';
import {geometry,exportDxf} from '../model.js';
import {annotatePlan,angleAt,pathInfo,shortestGap,foot,measureTargets,pickPoint,positionFrames,screenAxes,snapGuides,guideEdges,readingCSV} from '../plan-measure.js';
import {rectangleWalls,loopEdges,edgeGap} from '../curves.js';
import {viewPose} from '../plan-view.js';
import {measuredFrame} from '../placement.js';
const p=(x,y)=>({x,y}),room={L:6000,W:5000};
const f=measuredFrame(rectangleWalls(room.L,room.W),[],{slab:4000});
const line=(a,b)=>loopEdges([a,b])[0];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const circle=(x,y,r)=>loopEdges([{x:x-r,y,rise:r},{x:x+r,y,rise:r}]);

test('true plan distance, chain, concave area, perimeter and three point angle',()=>{
  assert.equal(pathInfo([p(0,0),p(3000,4000)]).length,5000);
  const vertices=[p(0,0),p(5,0),p(5,2),p(2,2),p(2,4),p(0,4)];
  assert.deepEqual(pathInfo(vertices),{length:14,area:14,perimeter:18});
  assert.equal(pathInfo(vertices.reverse()).area,14);
  assert.equal(pathInfo([p(0,0),p(5,5),p(0,4),p(6,0)]).area,undefined);
  assert.equal(pathInfo([p(0,0),p(2,0),p(1,0),p(1,1)]).area,undefined);
  near(angleAt(p(10,10),p(0,0),p(-20,0)),135);
  assert.equal(angleAt(p(0,0),p(0,0),p(1,2)),null);
});

test('closest points are on finite faces including sloped walls, crossings and circles',()=>{
  const wall=line(p(0,0),p(100,100));
  assert.deepEqual(foot(wall,p(20,0)),p(10,10));
  near(shortestGap([wall],[line(p(100,0),p(0,100))]).length,0);
  const edge=line(p(0,0),p(70,0));
  near(shortestGap([edge],[line(p(100,40),p(150,40))]).length,50);
  const a=circle(15,30,10),b=circle(45,70,5);
  near(shortestGap(a,b).length,35);
  near(shortestGap(a,[edge]).length,20);
  near(shortestGap([edge],a).length,20);
  near(shortestGap(a,circle(15,30,1)).length,9);
  for(const x of a)for(const y of [...b,edge,wall])near(shortestGap([x],[y]).length,edgeGap(x,y));
});

test('endpoints, intersections, internal panels, centre and perpendicular use real dimensions',()=>{
  const frame={...f,obstacles:[{center:p(860,400),radius:200,name:'Round'}]};
  const b={x:2000,y:1000,w:2000,h:3000};
  const targets=measureTargets(frame,[{...b,code:'A'}],[{bays:[{...b,w:1200}]}],[{axis:'x',value:2600}]);
  const pick=(x,y,options)=>pickPoint(targets,p(x,y),25,options);
  assert.equal(pick(8,8).type,'End');
  assert.equal(pick(3000,20).type,'Midpoint');
  assert.equal(pick(3000,2500).type,'Centre');
  assert.equal(pick(2601,1002).type,'Intersection');
  assert.equal(pick(860,400).type,'Centre');
  assert.equal(pick(3198,1700).type,'Free point');
  assert.equal(pick(3198,1700,{panels:true}).x,3200);
  assert.equal(pick(3722,15,{from:p(3720,800)}).type,'Perpendicular');
  assert.equal(pick(3722,15,{from:p(3720,800)}).x,3720);
  assert.equal(pick(1200,2000,{gap:true}),undefined);
});

test('moves are screen relative under rotation and reflection, never changing original coordinates',()=>{
  const boxes=[{x:400,y:800,w:400,h:900},{x:1700,y:600,w:300,h:600}];
  for(const angle of [0,25,90])for(const rotation of [0,90,180,270])for(const flip of [false,true]){
    const axes=screenAxes({angle},viewPose(rotation,flip,false));
    const [a,b]=positionFrames(boxes,0,[0],axes,'move',p(-152.4,500));
    const before=axes.to(boxes[0]),after=axes.to(a);
    near(after.x-before.x,-152.4);near(after.y-before.y,500);
    assert.equal(b,boxes[1]);
  }
  assert.equal(boxes[0].x,400);
});

test('equal clear gaps preserve outside frames with different widths and skip unselected units',()=>{
  const boxes=[{x:500,y:250,w:400,h:500},{x:2150,y:300,w:900,h:200},{x:3500,y:600,w:1200,h:510},{x:1100,y:2300,w:900,h:210}];
  const axes=screenAxes(f,viewPose());
  const [a,b,c,d]=positionFrames(boxes,0,[2,0,1],axes,'xspace');
  near(b.x-a.x-a.w,c.x-b.x-b.w);
  assert.equal(a.x,500);assert.equal(c.x,3500);assert.equal(d,boxes[3]);
  const aligned=positionFrames(boxes,1,[0,1,2],axes,'ymid');
  assert.ok(aligned.slice(0,3).every(b=>b.y+b.h/2===400));
  assert.throws(()=>positionFrames(boxes,1,[0,1],axes,'xspace'));
});

test('temporary guides snap a frame or the dragged side only, within pixel tolerance',()=>{
  const guides=[{axis:'x',value:1500},{axis:'y',value:1250}];
  const b={x:1008,y:760,w:1000,h:1000};
  assert.deepEqual(snapGuides(guides,b,room,12),{...b,x:1000,y:750});
  assert.deepEqual(snapGuides(guides,b,room,3),b);
  const out=snapGuides(guides,{...b,w:500},room,15,'e');
  assert.equal(out.w,492);assert.equal(out.y,b.y);
  assert.deepEqual(guideEdges(f,guides)[0].end,p(1500,5000));
});

test('CSV preserves coordinates and units for reference dimensions',()=>{
  const text=readingCSV([{type:'area',ps:[p(0,0),p(3000,0),p(3000,4000)]},{type:'angle',ps:[p(1,0),p(0,0),p(0,1)]}]);
  assert.match(text,/"6000000","12000"/);
  assert.match(text,/"90"/);
});

test('dense linework never drops a kept dimension from PDF plot or DXF, touching gap stays in register',()=>{
  const steps=[0,90,180,270].map(angle=>({type:'wall',angle,length:angle%180?5000:6000,rise:0}));
  const scene=geometry(steps,[],4000);
  for(let i=100;i<6000;i+=50){
    scene.paths.push({layer:'Panels',points:[f.world(p(i,0)),f.world(p(i,5000))]});
  }
  const plot={lines:[],labels:[],arcs:[],symbols:[]};
  const a={...p(1000,500),type:'Entered'},b={...p(4000,4500),type:'Entered'};
  assert.doesNotMatch(exportDxf(scene),/M1  <>/);
  const annotated=annotatePlan(scene,f,[{type:'distance',ps:[a,b]},{type:'gap',ps:[a,a]}]);
  exportDxf(annotated,plot);
  const dxf=exportDxf(annotated);
  assert.match(dxf,/M1  <>/);
  assert.match(dxf,/Plan distance - 5000 mm/);
  assert.match(dxf,/Plan gap - 0 mm/);
  assert.doesNotMatch(dxf,/M2  <>|NaN|Infinity/);
  assert.ok(plot.labels.some(l=>l.value==='M1  5000'));
});
