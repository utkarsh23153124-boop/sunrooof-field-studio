// Decorative profiles. Plan coordinates are mm, local Y runs up from the
// specified face. These recesses never determine installation clearances.
import * as T from './vendor/three/three.js';
import {timber,lightMap} from './room-finishes.js';

// Fill only the spaces between catalogue bays, leaving real wells for the light.
export function rails(unit,bays){
  const spans=[];
  const add=(x,y,w,h)=>{if(w>.001&&h>.001)spans.push({x,y,w,h});};
  const rows=new Map();
  for(const b of bays){
    if(!rows.has(b.y))rows.set(b.y,[]);
    rows.get(b.y).push(b);
  }
  let z=unit.y;
  for(const y of [...rows.keys()].sort((a,b)=>a-b)){
    add(unit.x,z,unit.w,y-z);
    let x=unit.x;
    for(const b of rows.get(y).sort((a,b)=>a.x-b.x)){
      add(x,y,b.x-x,b.h);
      x=b.x+b.w;z=y+b.h;
    }
    add(x,y,unit.x+unit.w-x,z-y);
  }
  add(unit.x,z,unit.w,unit.y+unit.h-z);
  return spans;
}

// Batch mitred steps and sloping reveals into a single mesh per portion.
// Each profile station is (inset, height, relative brightness).
function mouldings(){
  const vertices=[],colours=[],uv=[],index=[];
  function ring(q,profile){
    const corners=([d,h])=>[[q.x+d,h,q.y+d],[q.x+q.w-d,h,q.y+d],
      [q.x+q.w-d,h,q.y+q.h-d],[q.x+d,h,q.y+q.h-d]];
    for(let i=1;i<profile.length;i++){
      const prev=profile[i-1],next=profile[i],a=corners(prev),b=corners(next);
      for(let k=0;k<4;k++){
        const j=(k+1)%4,base=vertices.length/3;
        vertices.push(...a[k],...a[j],...b[j],...b[k]);
        index.push(base,base+1,base+2,base,base+2,base+3);
        for(const tone of [prev[2],prev[2],next[2],next[2]])colours.push(tone,tone,tone);
        const v=i/profile.length;
        uv.push(0,v-1/profile.length,1,v-1/profile.length,1,v,0,v);
      }
    }
  }
  function build(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(index);geo.computeVertexNormals();return geo;
  }
  return {ring,build};
}

export const grilleLevel=depth=>(depth-7)*.42;

export function buildPanel(draw,parent,panel,y,depth){
  const {unit:u,finish,glass,bars,lines,bays}=panel;
  const cl=u.family==='CL',mi=u.family==='MI',green=u.family==='GR';
  const wood=u.finish==='TK',metal=['TG','BZ'].includes(u.finish);
  const paint={color:finish,roughness:metal ? .49 : wood ? .5 : .67,metalness:metal ? .17 : 0,
    map:wood?draw.map('wood',timber):null};
  if(green&&wood)paint.color='#bd844d';
  const face=new T.MeshStandardMaterial(paint);
  const relief=new T.MeshStandardMaterial({...paint,vertexColors:true});
  // Light reflected inside the moulding grows towards the diffuser. Use
  // local height, so rotated panels and different drops shade consistently.
  const reveal=relief.userData.reveal={value:new T.Color(0xb3d9ff)};
  relief.onBeforeCompile=shader=>{
    shader.uniforms.revealTint=reveal;
    shader.uniforms.wellHeight={value:Math.max(1,depth-7)};
    shader.vertexShader='varying float wellY;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nwellY=position.y;');
    shader.fragmentShader='varying float wellY; uniform float wellHeight; uniform vec3 revealTint;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        float bounce=smoothstep(0.0,1.0,wellY/wellHeight);
        outgoingLight+=revealTint*bounce*(0.06+0.62*diffuseColor.rgb);
        #include <opaque_fragment>
      `);
  };
  const glow=new T.MeshBasicMaterial();
  const pattern=mi?(u.rotated?'across':'along'):'plain';
  glow.userData.diffuser=['day','golden','off'].map(key=>draw.map(key+pattern,()=>lightMap(key,pattern)));
  glow.map=glow.userData.diffuser[0];
  const box=(q,lo,hi,c)=>draw.box(parent,q.x+q.w/2,y+(lo+hi)/2,q.y+q.h/2,q.w,hi-lo,q.h,c);
  const {ring,build}=mouldings();
  const top=depth-7;
  for(const b of rails(u,bays))box(b,2,depth,face);
  ring(u,[[0,0,.28],[3,0,.28],[5,1,1.1],[9,1,.98],[10,2.5,.55]]);
  for(const b of bays){
    if(cl){
      // One deep surround shared by the paired consoles, with a central stile.
      ring(b,[[0,1,.5],[6,0,1.05],[9,4,.64],[10,9,.72],[14,10,1.4],[14,15,1],
        [10,18,.62],[10,top-22,1.55],[14,top-17,1.25],[16,top-17,.7],[20,top-7,1.5],[20,top,1]]);
    }else if(green){
      // Stepped timber (or white) returns, shadow groove and a narrow
      // light-catching bead at the back, as seen in the Modern gallery.
      ring(b,[[0,1,.41],[3,0,1.18],[6,1,.92],[7,4,.49],[7,10,.72],
        [5,12,1.04],[5,top-17,1.44],[9,top-14,.56],[9,top-9,.52],[13,top-8,1.31],[14,top,1.2]]);
    }else{
      ring(b,[[0,1,.36],[2,2,.75],[3,top-10,1.8],[6,top-5,.55],[7,top,1.1]]);
    }
  }
  if(cl){
    const lattice=new T.MeshStandardMaterial({...paint,color:new T.Color(finish).multiplyScalar(.73)});
    for(let i=0;i<glass.length;i+=2){
      const a=glass[i],b=glass[i+1];
      const mullion=u.rotated?{x:a.x,y:a.y+a.h,w:a.w,h:b.y-a.y-a.h}:{x:a.x+a.w,y:a.y,w:b.x-a.x-a.w,h:a.h};
      box(mullion,top-31,depth,face);
      ring(mullion,[[0,top-30,.62],[6,top-35,1.12],[11,top-36,1],[15,top-31,.7]]);
    }
    for(const b of bars)box(b,top-12,top+1,lattice);
  }else if(!mi){
    const rod=new T.MeshStandardMaterial({color:wood?'#927957':'#d6d7d3',roughness:.34,metalness:.32});
    for(const {from:[x,z],to:[a,b]} of lines)
      draw.cylinder(parent,new T.Vector3(x,y+grilleLevel(depth),z),new T.Vector3(a,y+grilleLevel(depth),b),green?7:5.5,rod);
  }
  for(const pane of glass)box(pane,top,depth,glow);
  const trim=draw.mesh(parent,build(),relief);
  trim.position.y=y;
  draw.batchBoxes(parent);
}

// Show a flush false ceiling only for a common finished level in the client view.
export function ceilingSurface(floor,panels){
  if(!panels.length||panels.some(p=>Math.abs(p.level-panels[0].level)>.01))return;
  const loop=pts=>pts.map(p=>new T.Vector2(p.x,-p.y));
  const shape=new T.Shape(loop(floor));
  for(const p of panels)shape.holes.push(new T.Path(loop(p.points)));
  const surface=new T.ShapeGeometry(shape);
  surface.rotateX(-Math.PI/2);
  surface.translate(0,panels[0].level+1,0);
  // Validate the cut area before using a triangulated ceiling, e.g. for
  // notched outlines or touching openings in older designs.
  const area=pts=>Math.abs(pts.reduce((a,p,i)=>{
    const q=pts[(i+1)%pts.length];return a+p.x*q.y-p.y*q.x;
  },0))/2;
  const expected=area(floor)-panels.reduce((a,p)=>a+area(p.points),0);
  const pos=surface.attributes.position,ix=surface.index.array;
  let actual=0;
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2];
    actual+=Math.abs((pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a))-
      (pos.getX(c)-pos.getX(a))*(pos.getZ(b)-pos.getZ(a)))/2;
  }
  if(!(expected>0&&Math.abs(actual-expected)<Math.max(2,expected*.00001))){
    surface.dispose();return;
  }
  return surface;
}
