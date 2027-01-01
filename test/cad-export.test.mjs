import test from 'node:test';
import assert from 'node:assert/strict';
import {rectangleWalls} from '../curves.js';
import {geometry,exportDxf,fitRunFaces,crossingCut,wallsFor} from '../model.js';

// Read group pairs, including repeated coordinates. Ignore symbol blocks and tables.
function entities(dxf){
  const tokens=dxf.split('\nENTITIES\n')[1].split('\n');
  const list=[];
  for(let i=0;i<tokens.length;i+=2){
    const key=Number(tokens[i]),value=tokens[i+1];
    if(key===0){
      if(value==='ENDSEC')return list;
      list.push({type:value,fields:{},values(k){return this.fields[k]?.map(Number)||[];},num(k){return this.values(k)[0];}});
    }else (list.at(-1).fields[key]??=[]).push(value);
  }
  assert.fail('Unterminated entity section');
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const fixture={type:'feature',wall:0,side:1,positionSource:'measured offsets'};
test('DXF preserves both tapered cuts, actual jambs and native dimension angles in mm',()=>{
  const steps=rectangleWalls(5000,5000);
  steps[2].length=7000;steps[3].derived=true;
  const walls=wallsFor(steps);
  const beam=fitRunFaces(walls,{...fixture,kind:'Beam',run:0,span:5000,width:400,gap:3093,drop:380,fitWall:true,followFaces:true});
  const col={...fixture,kind:'Column',run:2880,span:500,width:620,gap:2980,height:3500};
  const pieces=crossingCut(walls,beam,col).pieces;
  const door={...fixture,kind:'Door',wall:2,run:1450,span:1000,height:2250};
  const scene=geometry(steps,[col,...pieces,door],3500);
  const before=structuredClone(scene);
  const dxf=exportDxf(scene);
  assert.deepEqual(scene,before);
  assert.equal(exportDxf(scene),dxf);
  assert.match(dxf,/\$INSUNITS\n *70\n4\n/);
  assert.match(dxf,/B1 +DROP 380/);
  assert.match(dxf,/5385\.165 mm calculated/);
  const all=entities(dxf);
  const beams=all.filter(e=>e.type==='LWPOLYLINE'&&e.fields[8][0]==='Field_Beam');
  assert.equal(beams.length,2);
  for(const [i,b] of beams.entries()){
    const path=scene.paths.filter(p=>p.layer==='Beam')[i];
    assert.deepEqual(b.values(10),path.points.map(p=>p.x));
    assert.deepEqual(b.values(20),path.points.map(p=>-p.y));
    assert.equal(b.num(70),1);
  }
  const dims=all.filter(e=>e.type==='DIMENSION');
  assert.equal(dims.length,5);
  for(const [i,d] of dims.entries()){
    const angle=d.num(50)*Math.PI/180;
    const actual=Math.abs((d.num(14)-d.num(13))*Math.cos(angle)+(d.num(24)-d.num(23))*Math.sin(angle));
    near(actual,[5000,5000,7000,Math.hypot(5000,2000),1000][i]);
    assert.ok(d.fields[1][0].endsWith('<>'));
    assert.ok(dxf.includes('\nBLOCK\n')&&dxf.includes('\n'+d.fields[2][0]+'\n'));
  }
  near(dims[4].num(13),3550);
  near(dims[4].num(14),2550);
});
test('CAD uses true arcs and circles, leaving rounded dimensions and symbols separate',()=>{
  const scene=geometry(rectangleWalls(6400,4650,[600,700,0,200]),[
    {...fixture,kind:'Column',shape:'round',span:520,width:520,gap:1900,run:3000}
  ],3200);
  const dxf=exportDxf(scene),all=entities(dxf);
  const arcs=all.filter(e=>e.type==='LWPOLYLINE'&&e.fields[42]);
  assert.equal(arcs.length,3);
  for(const a of arcs)near(a.num(42),-Math.tan(Math.PI/8));
  const c=all.find(e=>e.type==='CIRCLE');
  near(c.num(40),260);
  near(c.num(10),3260);
  near(c.num(20),-2160);
  assert.match(dxf,/R 700 measured/);
  assert.match(dxf,/CH <>/);
});
test('Post draft panels keep their real positions and multiline notes cannot inject DXF entities',()=>{
  const scene=geometry(rectangleWalls(4200,3700),[],3210);
  const points=[{x:211.123456789,y:222},{x:1211,y:222},{x:1211,y:740},{x:211.123456789,y:740}];
  scene.paths.push({layer:'Sunrooof',points,closed:true});
  scene.notes.push({p:{x:700,y:450},panel:true,text:'Panel 1'});
  scene.title='Project\n0\nENDSEC\n0\nEOF';
  scene.review=['Review\n0\nLINE'];
  const dxf=exportDxf(scene);
  assert.doesNotMatch(dxf,/sunroo+f/i);
  const panel=entities(dxf).find(e=>e.fields[8][0]==='Field_CeilingPanel');
  assert.deepEqual(panel.values(10),points.map(p=>p.x));
  assert.deepEqual(panel.values(20),points.map(p=>-p.y));
  assert.match(dxf,/SR1/);
  assert.match(dxf,/FIELD NOTES +\/ +DRAFT/);
  assert.equal(dxf.split('\nEOF\n').length,2);
  points[0].x=NaN;
  assert.throws(()=>exportDxf(scene),/coordinate/);
});

test('model space shows measured sizes and drops locally, with all gaps in an optional block',()=>{
  const scene=geometry(rectangleWalls(6000,5000),[
    {...fixture,kind:'Column',span:500,width:620,run:2320,gap:2200,height:3500},
    {...fixture,kind:'Beam',span:2000,width:400,run:500,gap:500,heightReading:{from:'floor',mm:3120}},
    {...fixture,kind:'Door',span:1000,run:2900,height:2250},
    {...fixture,kind:'ACPipe',span:1800,width:100,run:650,gap:4200,drop:350}
  ],3500);
  const review='Review: Verify the duct.';
  scene.review=['DRAFT',review,review];
  const dxf=exportDxf(scene);
  const all=entities(dxf);
  const labels=all.filter(e=>e.type==='TEXT'&&e.fields[8][0]==='Field_Keys');
  const line=value=>labels.find(e=>e.fields[1][0]===value);
  assert.ok(line('C1  COLUMN'));
  assert.ok(line('500 x 620'));
  assert.ok(line('DR1  DOOR  1000 x 2250'));
  assert.ok(line('DIA 100  RUN 1800'));
  const beam=line('BEAM B1  DROP 380');
  assert.ok(beam.num(10)>500&&beam.num(10)<2500&&-beam.num(20)>500&&-beam.num(20)<900);
  assert.ok(all.some(e=>e.fields[1]?.includes('2x '+review)));
  assert.ok(!all.some(e=>e.type==='INSERT'||e.fields[1]?.some(v=>v.startsWith('Gaps ')||v.startsWith('MEASUREMENTS'))));
  assert.match(dxf,/\nBLOCK\n[^]*?\nFIELD_MEASUREMENTS\n[^]*?Gaps /);
});

test('tilted beam text follows the run and a conflicting level never becomes a confirmed drop',()=>{
  const f={...fixture,kind:'Beam',rotation:25,span:3100,width:450,run:500,gap:300,drop:380};
  const keys=feature=>entities(exportDxf(geometry(rectangleWalls(5000,4400),[feature],3500)))
    .filter(e=>e.type==='TEXT'&&e.fields[8][0]==='Field_Keys');
  near(keys(f).find(e=>e.fields[1][0].includes('BEAM B1')).num(50),-25);
  const values=keys({...f,underside:2700}).map(e=>e.fields[1][0]);
  assert.ok(values.includes('BEAM B1  CHECK HEIGHT'));
  assert.ok(!values.some(v=>v.includes('DROP 380')));
});

const wallInk=scene=>entities(exportDxf(scene)).filter(e=>e.fields[8]?.[0]==='Field_WallGraphic');

test('outer wall graphics meet at corners in both directions without covering jambs',()=>{
  for(const turn of [1,-1]){
    const steps=rectangleWalls(5400,3600).map(w=>({...w,angle:w.angle*turn}));
    const openings=[{...fixture,kind:'Door',run:500,span:1000},{...fixture,kind:'Window',run:2000,span:1200}];
    const scene=geometry(steps,openings,3000);
    const saved=structuredClone(scene),ink=wallInk(scene);
    assert.deepEqual(scene,saved);
    const top=ink.filter(e=>Math.abs(e.num(20)-60*turn)<1e-6&&Math.abs(e.num(21)-60*turn)<1e-6);
    assert.equal(top.length,3);
    for(const [i,[a,b]] of [[-60,500],[1500,2000],[3200,5460]].entries()){
      near(top[i].num(10),a);near(top[i].num(11),b);
    }
    for(const x of [500,1500,2000,3200]){
      assert.ok(ink.some(e=>e.num(10)===x&&e.num(11)===x&&e.num(20)===0&&e.num(21)===60*turn));
    }
  }
});

test('curved wall ink is concentric with the measured corner and keeps its sweep',()=>{
  const scene=geometry(rectangleWalls(5400,3600,[0,700,0,0]),[],3000);
  const arc=wallInk(scene).find(e=>e.type==='ARC');
  near(arc.num(10),4700);near(arc.num(20),-700);
  near(arc.num(40),760);
  near((arc.num(51)-arc.num(50)+360)%360,90);
  const face=scene.paths.find(p=>p.bulge);
  near(face.bulge,-Math.tan(Math.PI/8));
});

test('tilted outer lines join without changing interior dimensions',()=>{
  const steps=rectangleWalls(5000,5000);
  steps[2].length=7000;steps[3].derived=true;
  const scene=geometry(steps,[],3500),ink=wallInk(scene);
  assert.equal(ink.length,4);
  for(const [i,e] of ink.entries()){
    const next=ink[(i+1)%4],w=scene.walls[i];
    near(e.num(11),next.num(10));near(e.num(21),next.num(20));
    const dx=w.end.x-w.start.x,dy=w.end.y-w.start.y;
    for(const k of [10,11]){
      near(((e.num(k)-w.start.x)*dy+(e.num(k+10)+w.start.y)*dx)/w.length,7000/90);
    }
  }
});
