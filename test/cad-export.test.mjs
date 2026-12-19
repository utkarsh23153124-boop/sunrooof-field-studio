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
  const panel=entities(dxf).find(e=>e.fields[8][0]==='Field_Sunrooof');
  assert.deepEqual(panel.values(10),points.map(p=>p.x));
  assert.deepEqual(panel.values(20),points.map(p=>-p.y));
  assert.match(dxf,/SR1/);
  assert.match(dxf,/FIELD NOTES +\/ +DRAFT/);
  assert.equal(dxf.split('\nEOF\n').length,2);
  points[0].x=NaN;
  assert.throws(()=>exportDxf(scene),/coordinate/);
});
