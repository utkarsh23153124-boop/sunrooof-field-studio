import {loadSample,detailLevels} from './room-samples.js';
import {hours} from './daylight.js';
// Read-only architectural cutaway. Survey (x,y) maps to world (x,z), in mm.
// Finish geometry is decorative and never leaves this module.
import * as T from './vendor/three/three.js';
import {segmentPoints,pipeAxis} from './room-preview.js';
import {inspectRoom,outline,walkable,blocksWalking} from './room-inspect.js';
import {faces,startVideo} from './room-tour.js';
import {columnParts,trimCuts,visibleParts} from './room-joints.js';
import {floorRouter,journey,pacing,pixelRatio,wallFrame} from './room-navigation.js';
import {walkInput,floorMotion} from './room-walk.js';
import {controls} from './room-controls.js';
import {wallWinding} from './openings.js';
import {bottomHeight,pipeKinds,gapTypes,catalogue,needsBottom,serviceDiameter} from './model.js';

const vec=(p,y)=>new T.Vector3(p.x,y,p.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
function group(parent){
  const g=new T.Group();parent.add(g);return g;
}
import {texture,timber,veneer,linen,sillStone,stone,wallFinish,plasterMap,windowMap,daylightDirection,ceilingMap,roomLight,panelSources} from './room-finishes.js';
import {addPlanter,gardenLayout,setPlanterFinish} from './room-planters.js';
import {buildPanel,ceilingSurface,grilleLevel} from './room-panels.js';
function studio(){
  const materials=new Map(),cube=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,28);
  function material(color){
    if(typeof color!=='string')return color;
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.67}));
    return materials.get(color);
  }
  function mesh(parent,geo,color){
    const obj=new T.Mesh(geo,material(color));
    obj.castShadow=!obj.material.transparent;obj.receiveShadow=true;
    parent.add(obj);return obj;
  }
  function box(parent,x,y,z,w,h,d,color){
    if(!(w>0&&h>0&&d>0))return;
    const obj=mesh(parent,cube,color);
    obj.position.set(x,y,z);obj.scale.set(w,h,d);return obj;
  }
  function cylinder(parent,a,b,r,color){
    const v=b.clone().sub(a),len=v.length();
    if(!(len>0&&r>0))return;
    const obj=mesh(parent,rod,color);
    obj.position.copy(a).lerp(b,.5);obj.scale.set(r,len,r);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
    return obj;
  }
  function prism(parent,pts,lo,hi,color){
    if(pts.length<3||!(hi>lo))return;
    const shape=new T.Shape(pts.map(p=>new T.Vector2(p.x,-p.y)));
    const geo=new T.ExtrudeGeometry(shape,{depth:hi-lo,bevelEnabled:false});
    geo.rotateX(-Math.PI/2);
    const obj=mesh(parent,geo,color);obj.position.y=lo;
    return obj;
  }
  function local(parent,a,b){
    const g=group(parent);g.position.copy(vec(a,0));g.rotation.y=-angle(a,b);return g;
  }
  // Keep batches local to one portion so taps still resolve to the right unit.
  function batchBoxes(parent){
    const batches=new Map();
    for(const child of parent.children){
      if(child.geometry!==cube&&child.geometry!==rod)continue;
      if(!batches.has(child.material))batches.set(child.material,[]);
      batches.get(child.material).push(child);
    }
    for(const [mat,boxes] of batches){
      if(boxes.length<3)continue;
      const mesh=new T.InstancedMesh(boxes[0].geometry,mat,boxes.length);
      boxes.forEach((box,i)=>{box.updateMatrix();mesh.setMatrixAt(i,box.matrix);});
      mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;
      parent.remove(...boxes);parent.add(mesh);
    }
  }
  const maps=new Map();
  function map(key,make){
    if(!maps.has(key))maps.set(key,make());
    return maps.get(key);
  }
  return {mesh,box,cylinder,prism,local,batchBoxes,map,maps};
}
const plaster='#f6f3e9',trim='#fffcf1',ink='#344549',brass='#c7964f';
// A pair of gathered sheers hangs just inside the reveal. These meshes
// only exist as a presentation finish and never participate in clearance checks.
function sheers(draw,frame,start,end,lo,hi){
  const g=group(frame),w=end-start,h=hi-lo;
  g.visible=false;g.userData.curtain=true;
  // The two curtains have opposite winding. The compact Three build only
  // uses the matching face for each sheet.
  const weave=draw.map('linen',linen);
  for(const side of [-1,1]){
    const fabric=new T.MeshStandardMaterial({color:'#fff9eb',roughness:1,side:side<0?0:T.BackSide,
      bumpMap:weave,bumpScale:.4,vertexColors:true,transparent:true,opacity:.84,depthWrite:false});
    const geo=new T.PlaneGeometry(1,1,44,6),p=geo.attributes.position;
    const shades=[];
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)+.5,v=p.getY(i)+.5;
      const fold=Math.cos(u*10*Math.PI+v*.52);
      const lit=.68+.26*fold+.06*Math.sin(10*Math.PI*u);
      shades.push(lit,lit,lit);
      const x=(side<0?start:end)-side*(u*w*(.215-.045*v));
      p.setXYZ(i,x,lo+v*h+(1-v)*(5+fold*4),108+fold*(14+(1-v)*10));
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    geo.computeVertexNormals();draw.mesh(g,geo,fabric);
  }
  draw.box(g,(start+end)/2,hi-8,108,w,16,52,'#ddd6c7');
  return g;
}

// The view belongs to the room. Camera rays sample the same panorama through
// every opening, so the horizon stays level across different sill heights.
function glazing(draw){
  const map=draw.map('window',windowMap);
  const glass=new T.MeshBasicMaterial({map});
  glass.userData.window=true;
  if(!map.userData.panorama)return glass;
  const rotation={value:0};
  glass.userData.gardenRotation=rotation;
  glass.onBeforeCompile=shader=>{
    shader.uniforms.gardenRotation=rotation;
    shader.vertexShader='varying vec3 windowRay; varying vec3 windowNormal;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 worldPoint=(modelMatrix*vec4(position,1.0)).xyz;
        windowRay=isOrthographic ? -vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z) : worldPoint-cameraPosition;
        windowNormal=normalize(mat3(modelMatrix)*normal);
      `);
    shader.fragmentShader='uniform float gardenRotation; varying vec3 windowRay; varying vec3 windowNormal;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 ray=normalize(windowRay);
        vec2 skyUV=vec2(gardenRotation+atan(ray.x,-ray.z)/6.2831853,0.51+asin(clamp(ray.y,-1.0,1.0))/3.14159265);
        vec3 garden=texture2D(map,skyUV,.25).rgb;
        // Daylight through neutral low-iron glazing, with a subtle grazing reflection.
        float edge=pow(1.0-abs(dot(ray,normalize(windowNormal))),3.0);
        float daylight=diffuseColor.g;
        vec3 sky=mix(garden,vec3(dot(garden,vec3(.25,.65,.10))),.26);
        diffuseColor.rgb*=1.43*sky/(1.0+.55*sky)+vec3(.042,.058,.067);
        diffuseColor.rgb+=vec3(.73,.83,.91)*(.017+.28*edge)*(.4+.6*daylight);
      `);
  };
  return glass;
}

// These are finish profiles within the measured opening, in wall-local mm.
// Shrink profiles, not the recorded opening, for small vents and narrow lights.
export function windowProfile(style,w,h){
  const count=style==='panel'?3:style==='french'||style==='sliding'?2:1;
  const scale=Math.min(1,w/(count*210),h/210);
  const inset=26*scale,step=(w-2*inset)/count;
  return {count,scale,inset,step};
}
function windowFrame(draw,g,style,start,end,lo,hi){
  const w=end-start,h=hi-lo,x=(start+end)/2,y=(hi+lo)/2;
  if(!(w>0&&h>0))return;
  const {scale:s,inset,step,count}=windowProfile(style,w,h);
  const {box}=draw,sliding=style==='sliding',french=style==='french';
  const metal=draw.map('anodised',()=>new T.MeshStandardMaterial({
    color:'#595750',roughness:.34,metalness:.23
  }));
  const gasket='#232729',lip='#a9a79e';
  // A recessed subframe leaves the plaster reveal visible on all four sides.
  function ring(cx,width,height,z,d,b,mat){
    for(const side of [-1,1]){
      box(g,cx+side*(width-b)/2,y,z,b,height,d,mat);
      box(g,cx,y+side*(height-b)/2,z,width-2*b,b,d,mat);
    }
  }
  ring(x,w,h,-74,82,inset,metal);
  ring(x,w,h,-32,3,5*s,lip);
  ring(x,w-inset,h-inset,-32,3,6*s,gasket);
  const pane=box(g,x,y,-110,w-2*inset,h-2*inset,4,glazing(draw));
  pane.castShadow=false;pane.receiveShadow=false;
  const leafH=h-inset*2,rail=(count===3?16:24)*s;
  for(let i=0;i<count;i++){
    const cx=start+inset+(i+.5)*step,depth=sliding&&i===1?-77:-44;
    ring(cx,step,leafH,depth,30,rail,metal);
    ring(cx,step-rail*2,leafH-rail*2,depth-10,10,7*s,gasket);
    ring(cx,step-rail*2+8*s,leafH-rail*2+8*s,depth+12,7,4*s,lip);
    if(french)box(g,cx,y,depth,step-2*rail,22*s,27,metal);
    if((french||sliding)&&i===0&&step>180&&leafH>320){
      const lock=cx+step/2-rail/2,level=y-Math.min(110,leafH*.16);
      box(g,lock,level,-22,22,144,16,gasket);
      box(g,lock,level,-12,16,132,7,lip);
      if(french){
        box(g,lock,level+32,7,21,23,40,metal);
        box(g,lock-50,level+32,30,119,18,19,lip);
      }else box(g,lock,level,-7,9,91,4,metal);
    }
  }
  if(sliding)for(const z of [-77,-44])box(g,x,lo+inset,z,w-2*inset,6,8,lip);
  if(lo>40){
    const sill=draw.map('sill',()=>new T.MeshStandardMaterial({map:sillStone(),roughness:.4}));
    box(g,x,lo-9,33,w+48*s,24,68,sill);
    box(g,x,lo-23,22,w+38*s,5,46,'#a99e8d');
  }
  draw.batchBoxes(g);
}

function opening(draw,g,f,start,end,lo,hi){
  const {box}=draw,w=end-start,h=hi-lo,x=(start+end)/2,y=(hi+lo)/2;
  if(f.kind==='WallCutout'||f.kind==='Opening'||f.swing==='plain')return;
  if(f.kind==='Window')return windowFrame(draw,g,f.pane,start,end,lo,hi);
  const c='#714c32';
  for(const s of [start+20,end-20])box(g,s,y,-54,40,h,110,c);
  box(g,x,hi-22,-54,w,44,110,c);
  const pair=f.swing?.startsWith('double')||f.swing==='sliding',leaf=(w-80)/(pair?2:1);
  const oak=draw.map('doorVeneer',veneer);
  const face=new T.MeshStandardMaterial({color:'#f6e4cc',map:oak,roughness:.49});
  const casing=new T.MeshStandardMaterial({color:'#bca993',map:oak,roughness:.62});
  const hardware=new T.MeshStandardMaterial({color:'#e6bf80',metalness:.42,roughness:.29});
  for(const edge of [start+15,end-15])box(g,edge,y,7,60,h,17,casing);
  box(g,x,hi-13,7,w+30,55,17,casing);
  for(let i=0;i<(pair?2:1);i++){
    const center=start+40+(i+.5)*leaf,sign=i||f.swing?.startsWith('end')?-1:1;
    const pivot=group(g),door=group(pivot);
    pivot.position.set(center-sign*leaf/2,0,-46);door.position.copy(pivot.position).multiplyScalar(-1);
    pivot.userData.door={sign,slide:f.swing==='sliding',leaf,out:f.swing?.endsWith('Out'),x:pivot.position.x};
    box(door,center,y-20,-46,leaf-5,h-55,46,face);
    for(const t of [-1,1]){
      box(door,center,y-20,-46+t*25,leaf-117,h-201,9,'#573c2b');
      box(door,center,y-20,-46+t*31,leaf-132,h-216,7,face);
      const handle=center+sign*(leaf/2-90);
      box(door,handle,Math.min(1020,h*.5),-46+t*42,42,160,30,ink);
      const lever=Math.min(1020,h*.5)+42;
      box(door,handle,lever,-46+t*57,22,22,46,hardware);
      box(door,handle-sign*57,lever,-46+t*80,137,21,24,hardware);
    }
  }
}
// A straight wall can have several survey IDs, even across the closing
// point. Share a finish across them while keeping each wall separately pickable.
export function plasterRuns(walls){
  const parts=walls.map(wall=>{
    const pts=segmentPoints(wall);
    const length=pts.slice(1).reduce((sum,p,i)=>sum+distance(pts[i],p),0);
    return {wall,pts,length};
  });
  const starts=parts.map(({wall},i)=>{
    const prev=walls[(i+walls.length-1)%walls.length];
    return !!(wall.rise||prev.rise)||distance(prev.end,wall.start)>.01||
      Math.cos(angle(prev.start,prev.end)-angle(wall.start,wall.end))<1-1e-10;
  });
  const first=Math.max(0,starts.indexOf(true));
  let run;
  for(let n=0;n<parts.length;n++){
    const i=(first+n)%parts.length,part=parts[i];
    if(!n||starts[i])run={length:0};
    part.run=run;part.offset=run.length;
    run.length+=part.length;
  }
  return parts;
}

// At a re-entrant corner the square end of each wall can sit exactly on
// the neighbouring plaster. Join the backs on the angle bisector instead.
// The measured room boundary is the front face and stays fixed.
const wallDepth=120;
export function wallMitre(a,b,c,wind){
  const u=distance(a,b),v=distance(b,c);
  if(!u||!v)return 0;
  const ax=(b.x-a.x)/u,ay=(b.y-a.y)/u,bx=(c.x-b.x)/v,by=(c.y-b.y)/v;
  const turn=wind*(ax*by-ay*bx);
  if(turn>=-1e-8)return 0;
  return -wallDepth*turn/Math.max(1e-8,1+ax*bx+ay*by);
}
function mitreBack(geometry,width,left,right){
  if(!left&&!right)return geometry;
  // Keep a narrow jamb or a short return from folding inside out.
  const scale=Math.min(.999/(left+right),1/width);
  const {position}=geometry.attributes;
  for(let i=0;i<position.count;i++){
    if(position.getZ(i)>0)continue;
    const x=position.getX(i);
    position.setX(i,x+(x<0?left:-right)*scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The plaster map darkens the perimeter. Sample it in whole-wall coordinates
// so a lintel, a sill and their neighbours meet at the same shade and scale.
export function wallPlasterGeometry(from,to,bottom,top,length,height,left=0,right=0){
  const geometry=new T.BoxGeometry();
  const {position,uv}=geometry.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)<0?from:to;
    const y=position.getY(i)<0?bottom:top;
    uv.setXY(i,x/length,y/height);
  }
  return mitreBack(geometry,to-from,left,right);
}

// Flush wall markings share a texture by kind. Diameter and gaps come only
// from the survey. A decal never adds pipe length or room obstructions.
function addFixture(draw,parent,f,h){
  const map=draw.map('ept-'+f.type,()=>texture(256,ctx=>{
    const gradient=(a,b)=>{
      const fill=ctx.createLinearGradient(0,0,80,256);
      fill.addColorStop(0,a);fill.addColorStop(1,b);return fill;
    };
    const disc=(x,y,r,color)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
    };
    const inset=(x,y,w,h,r,color)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
    };
    if(f.round){
      disc(128,128,128,'#384750');
      disc(128,128,122,gradient('#ffffff','#768089'));
      disc(128,128,99,f.type==='gas'?'#d69b43':f.type==='water'||f.type==='ro'?'#187597':'#66747a');
      disc(128,128,85,gradient('#12191e','#455159'));
      if(f.type==='chimney'){
        ctx.clip();ctx.fillStyle='#bfcbcd';
        for(let y=65;y<210;y+=26)ctx.fillRect(32,y,192,8);
      }
      return;
    }
    inset(0,0,256,256,18,'#516269');
    inset(5,5,246,246,15,gradient('#ffffff','#c6ced0'));
    inset(13,13,230,223,11,'#faf9f4');
    if(f.type==='switch'){
      for(const x of [36,132]){
        inset(x,39,88,175,7,'#465257');
        inset(x+5,44,78,158,5,gradient('#d4d7d7','#ffffff'));
        inset(x+32,65,23,5,2,'#35786a');
      }
    }else if(f.type.startsWith('socket')){
      for(const [x,y,r] of [[128,76,24],[75,166,18],[181,166,18]]){
        disc(x,y,r+5,'#b7bdbc');disc(x,y,r,'#1b2327');
      }
    }else{
      disc(128,128,40,'#acb5b4');disc(128,128,29,'#324648');
    }
  }));
  const material=new T.MeshStandardMaterial({map,roughness:.58,alphaTest:.45,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const plate=draw.mesh(parent,new T.PlaneGeometry(f.width,f.height),material);
  if(f.surface){
    const floor=f.surface==='floor';
    plate.position.set(f.center.x,floor?0:h,f.center.y);
    plate.rotation.set(floor?-Math.PI/2:Math.PI/2,-Math.atan2(f.u.y,f.u.x),0,'YXZ');
  }else plate.position.set(f.run,f.bottom+f.height/2,0);
  plate.userData.fixture=f;plate.castShadow=false;plate.name=f.code;
  return plate;
}
function buildShell(draw,layers,walls,objects,h,fixtures=[]){
  const {box,local,prism}=draw,wind=wallWinding(walls),sides=[];
  const runs=plasterRuns(walls),floor=runs.flatMap(({pts})=>pts.slice(0,-1));
  const mitres=floor.map((p,i)=>wallMitre(floor.at(i-1),p,floor[(i+1)%floor.length],wind));
  const base=group(layers.base);
  const finish=new T.MeshStandardMaterial({color:'#faf7f4',map:draw.map('plaster',plasterMap),roughness:.9});
  layers.plaster=finish;
  const columns=layers.model.items.filter(i=>i.kind==='Column'&&i.hi>0&&!i.reason);
  const windows=[];layers.curtains=[];
  const contact=draw.map('contact',()=>texture(128,(ctx,n)=>{
    const shadow=ctx.createLinearGradient(0,n,0,0);
    shadow.addColorStop(0,'#23150000');shadow.addColorStop(.8,'#2e1a0b37');shadow.addColorStop(1,'#20140999');
    ctx.fillStyle=shadow;ctx.fillRect(0,0,n,n);
  }));
  const shade=new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false});
  for(const {wall,pts,run,offset:startOffset} of runs){
    let offset=startOffset;
    const gaps=objects.filter(o=>gapTypes.has(o.kind)&&o.wall===wall.index).sort((a,b)=>a.run-b.run);
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],len=distance(a,b),g=local(layers.walls,a,b);
      g.scale.z=wind;g.userData.item=layers.model.items[wall.index];
      const nx=wind*(b.y-a.y)/len,nz=-wind*(b.x-a.x)/len;
      const left=mitres[sides.length],right=mitres[(sides.length+1)%floor.length];
      const marks=fixtures.filter(f=>f.wall===wall.index).map(f=>addFixture(draw,g,f));
      sides.push({g,nx,nz,wall:wall.index,marks,score:gaps.length+marks.length});
      const strip=local(base,a,b);strip.scale.z=wind;
      box(strip,len/2,-72,-60,len+2,144,120,'#d2c4b4');
      const cuts=trimCuts(columns,a,b,wind);
      const skirting=(from,to,low,high,depth,color)=>{
        if(!cuts.length)return box(g,(from+to)/2,(low+high)/2,7,to-from,high-low,depth,color);
        const back=7-depth/2,front=7+depth/2;
        const strip=[{x:from,y:back},{x:to,y:back},{x:to,y:front},{x:from,y:front}];
        for(const part of visibleParts(strip,cuts))prism(g,part,low,high,color);
      };
      const solid=(from,to,bottom,top)=>{
        const x=(from+to)/2,w=to-from;
        if(w<.01||top-bottom<.01)return;
        const l=from===0?left:0,r=to===len?right:0;
        const piece=box(g,x,(top+bottom)/2,-wallDepth/2,w,top-bottom,wallDepth,finish);
        // Never reshape the shared unit cube. Leave opening edges square.
        if(l||r||w<run.length||bottom>0||top<h)
          piece.geometry=wallPlasterGeometry(offset+from,offset+to,bottom,top,run.length,h,l,r);
        if(top===h){
          const cap=box(g,x,h-3,-wallDepth/2,w,7,wallDepth+2,'#b9ad9b');
          if(l||r)cap.geometry=mitreBack(new T.BoxGeometry(),w,l,r);
        }
        if(bottom===0){
          skirting(from,to,0,92,16,trim);
          skirting(from,to,92,98,19,'#bcad97');
          const ao=draw.mesh(g,new T.PlaneGeometry(w,155),shade);
          ao.rotation.x=-Math.PI/2;ao.position.set(x,1,91);
        }
      };
      let cursor=0;
      for(const f of gaps){
        if(wall.rise){layers.omitted=true;continue;}
        const start=clamp(f.run,cursor,len),end=clamp(f.run+f.span,start,len);
        solid(cursor,start,0,h);cursor=end;
        if(f.openSide)continue;
        const top=f.kind==='WallCutout'&&Number.isFinite(f.topDrop)?h-f.topDrop:null;
        const lo=f.kind==='Window'?f.sill:f.kind==='WallCutout'&&top!=null?top-f.height:0;
        const hi=top??lo+f.height;
        if(!Number.isFinite(lo)||!(f.height>0&&hi<=h&&lo>=0)||f.kind==='WallCutout'&&top==null){
          layers.omitted=true;solid(start,end,0,h);continue;
        }
        solid(start,end,0,lo);solid(start,end,hi,h);
        const frame=group(g);frame.userData.item=layers.model.byFeature.get(f);
        opening(draw,frame,f,start,end,lo,hi);
        if(f.kind==='Window'&&f.swing!=='plain'&&end-start>80&&hi-lo>80){
          const reach=Math.min(145,start,len-end);
          layers.curtains.push(sheers(draw,frame,start-reach,end+reach,Math.min(25,lo),Math.min(h-10,hi+130)));
          windows.push({nx,nz,offset:wind*(len-start-end),area:(end-start-80)*(hi-lo-80)});
        }
        if(f.kind==='WallCutout'||f.kind==='Opening'){
          const hit=box(frame,(start+end)/2,(lo+hi)/2,-60,end-start,hi-lo,110,
            new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
          if(hit)hit.userData.pickOnly=true;
        }
      }
      solid(cursor,len,0,h);
      offset+=len;
    }
  }
  // Join the outer faces at convex corners without expanding the measured interior.
  const corners=[];
  sides.forEach((s,i)=>{
    const prev=sides[(i+sides.length-1)%sides.length],p=floor[i];
    const dot=s.nx*prev.nx+s.nz*prev.nz;
    if(wind*(prev.nx*s.nz-prev.nz*s.nx)<.0001||dot<-.92)return;
    const offset=(x,y)=>({x:p.x+wallDepth*x,y:p.y+wallDepth*y});
    const pts=[p,offset(prev.nx,prev.nz),offset((prev.nx+s.nx)/(1+dot),(prev.nz+s.nz)/(1+dot)),offset(s.nx,s.nz)];
    prism(base,pts,-144,0,'#d2c4b4');
    const corner=group(layers.walls);
    prism(corner,pts,0,h-6,plaster);prism(corner,pts,h-6,h,'#b9ad9b');
    corners.push({corner,s,prev});
  });
  const lid=prism(layers.lid,floor,h,h+95,'#fffdfa');
  layers.slab=lid;lid.castShadow=false;
  prism(base,floor,-155,-15,'#877764');
  layers.floor=prism(base,floor,-15,0,new T.MeshStandardMaterial({map:timber(true),roughness:.77}));
  layers.planeMarks=fixtures.filter(f=>f.surface).map(f=>addFixture(draw,f.surface==='floor'?base:layers.lid,f,h));
  // Orient the environment once for the main opening, then keep the same
  // bearing for every pane, including reflected or rotated plans.
  const main=windows.reduce((a,b)=>!a||a.area<b.area?b:a,null);
  if(main)layers.walls.traverse(obj=>{
    const rotation=obj.material?.userData.gardenRotation;
    if(rotation)rotation.value=.761-Math.atan2(main.nx,-main.nz)/TAU;
  });
  return {floor,sides,corners,sun:daylightDirection(windows)};
}

const colors={
  Column:'#374343',Partition:'#c9bdac',Wardrobe:'#b68861',SunkenSlab:'#ab97c4',
  Girder:'#508672',Beam:'#78b49b',Lintel:'#8aab9a',Duct:'#69a4b6',Grille:'#d6e0df',
  FirePipe:'#df3328',ACPipe:'#268da1',Pipe:'#33809b',WaterPipe:'#497dc6',
  PlumbingPipe:'#627780',Conduit:'#cc8e4a',Cove:'#f9dc98',AC:'#e7eff0',
  Ceiling:'#f0e7d5',CableTray:'#63777a',SlidingTrack:'#7b8384',Pool:'#8abdc8'
};
function pipe(draw,g,path,lo,color,wall){
  const {route:r}=path.feature,pts=path.points;
  const radius=serviceDiameter(path.feature)/2,y=lo+radius;
  if(!(radius>0)||!r&&pts.length!==4)return false;
  const axis=pipeAxis(wall,path),[a,b]=axis;
  if(r?.turn){
    const curve=new T.CatmullRomCurve3(axis.map(p=>vec(p,y)));
    draw.mesh(g,new T.TubeGeometry(curve,24,radius,24,false),color);
  }else{
    const start=vec(a,y),end=vec(b,y);
    draw.cylinder(g,start,end,radius,color);
    const len=distance(a,b);
    if(len>radius*5){
      const unit=end.clone().sub(start).normalize(),band=Math.min(28,radius*.4);
      for(const offset of [band,len-2*band]){
        const edge=start.clone().addScaledVector(unit,offset);
        draw.cylinder(g,edge,edge.clone().addScaledVector(unit,band),radius*1.09,'#637577');
      }
    }
  }
  return true;
}
function sprinkler(draw,g,path,bottom){
  const f=path.feature,head=f.sprinklers[path.headIndex],y=head.level;
  if(!(y>0))return false;
  const level=f.kind==='FirePipe'&&Number.isFinite(bottom)?bottom+serviceDiameter(f)/2:y+70;
  if(path.branch){
    draw.cylinder(g,vec(path.points[0],level),vec(path.points[1],level),13,colors.FirePipe);return true;
  }
  const p=path.center,tip=vec(p,y),dir=new T.Vector3(0,head.type==='upright'?-1:1,0);
  if(path.facing!=null){
    const a=path.facing*Math.PI/180;
    dir.set(-Math.cos(a),0,-Math.sin(a));
  }
  const at=t=>tip.clone().addScaledVector(dir,t);
  if(path.facing==null&&Math.abs(level-y)>55)draw.cylinder(g,at(55),vec(p,level),14,colors.FirePipe);
  draw.cylinder(g,tip,at(7),33,brass);
  draw.cylinder(g,at(7),at(45),9,'#ed382a');
  draw.cylinder(g,at(45),at(64),22,brass);
  return true;
}
function grille(draw,parent,pts,y,side){
  const [a,b,,d]=pts,g=draw.local(parent,a,b),w=distance(a,b),depth=distance(a,d);
  const sign=Math.sign((b.x-a.x)*(d.y-a.y)-(b.y-a.y)*(d.x-a.x))||1;
  g.scale.z=sign;
  const face=side==='a'?0:depth;
  if(side&&side!=='bottom'){
    draw.box(g,w/2,y+57,face,w*.94,98,8,ink);
    for(let i=1;i<5;i++)draw.box(g,w/2,y+20*i,face,w*.92,9,16,trim);
  }else{
    draw.box(g,w/2,y,depth/2,w*.92,8,depth*.89,ink);
    for(let i=1;i<=9;i++)draw.box(g,w/2,y,depth*i/10,w*.93,16,depth*.048,trim);
  }
}
function buildFeatures(draw,layers,scene,objects,h){
  const beams=layers.model.items.filter(i=>['Beam','Girder'].includes(i.kind)&&!i.reason&&i.hi>i.lo);
  for(const path of scene.paths){
    const f=path.feature;
    if(!f||gapTypes.has(f.kind)||path.layer==='Stair'&&!path.closed)continue;
    const k=f.kind,area=catalogue[k]?.group;
    const item=layers.model.byPath.get(path)||layers.model.byFeature.get(f);
    if(!item)continue;
    const g=group(area==='Services'||path.headIndex!=null?layers.services:layers.structure);
    g.userData.item=item;
    const bottom=bottomHeight(f,scene.slab,objects);
    if(path.headIndex!=null){
      if(!sprinkler(draw,g,path,bottom))layers.omitted=true;
      continue;
    }
    if(path.outletIndex!=null){
      if(!path.closed)continue;
      const o=f.outlets[path.outletIndex];
      if(!Number.isFinite(bottom)){layers.omitted=true;continue;}
      const y=bottom-o.drop;
      draw.prism(g,path.points,y,o.face==='bottom'?bottom+10:y+114,trim);
      grille(draw,g,path.points,y,o.face);continue;
    }
    const pts=outline(path),color=colors[k]??'#b8b2a8';
    if(k==='WallFace'){
      const [a,b]=pts;
      draw.box(draw.local(g,a,b),distance(a,b)/2,h/2,0,distance(a,b),h,8,plaster);
      layers.thin=true;continue;
    }
    if(['Lift','Pool','Stair'].includes(k)){
      // These are survey zones, not a measured flight or lift cabin.
      draw.prism(g,pts,1,6,color);
      if(f.stairs)for(const mark of scene.paths){
        if(mark.feature!==f||mark.closed)continue;
        for(let i=1;i<mark.points.length;i++)
          draw.cylinder(g,vec(mark.points[i-1],9),vec(mark.points[i],9),5,ink);
      }
      layers.thin=true;continue;
    }
    const lo=item.lo,limit=f.localSlab??f.upperLevel??h;
    // An unmeasured overhead service must never look like a floor-level run.
    if(item.pipeIssue||needsBottom(k)&&!(lo>0)){layers.omitted=true;continue;}
    if(item.mismatch||!Number.isFinite(lo)||lo<0||lo>limit+.01||item.hi>limit+.01){
      const ghost=draw.prism(g,pts,1,4,new T.MeshStandardMaterial({color:'#d69a38',transparent:true,opacity:.55}));
      if(ghost)ghost.userData.ghost=true;
      layers.omitted=true;continue;
    }

    if(pipeKinds.has(k)||k==='Duct'&&f.section==='round'){
      const diameter=serviceDiameter(f);
      if(lo+diameter>limit+.01||!pipe(draw,g,path,lo,color,scene.walls[f.wall]))layers.omitted=true;
      continue;
    }
    const hi=item.hi??lo+2;
    if(item.hi==null)layers.thin=true;
    if(!(hi>lo)){layers.omitted=true;continue;}
    if(k==='Column'&&item.hi!=null){
      const pieces=columnParts(item,beams);
      if(pieces){
        for(const piece of pieces)draw.prism(g,piece.points,piece.lo,piece.hi,color);
        continue;
      }
    }
    if(path.radius>0){
      draw.cylinder(g,vec(path.center,lo),vec(path.center,hi),path.radius,k==='Sprinkler'?brass:color);
      continue;
    }
    const solid=draw.prism(g,pts,lo,hi,color);
    if(item.hi==null&&solid){
      solid.material=solid.material.clone();solid.material.transparent=true;solid.material.opacity=.63;
      for(const {start,end} of item.edges){
        const a=vec(start,lo),b=vec(end,lo),n=Math.min(80,Math.max(1,Math.ceil(a.distanceTo(b)/135)));
        for(let i=0;i<n;i++)draw.cylinder(g,a.clone().lerp(b,i/n),a.clone().lerp(b,(i+.6)/n),5,'#986112');
      }
    }
    if(pts.length!==4)continue;
    if(k==='Grille'||k==='AC')grille(draw,g,pts,lo);
    if(k==='Duct'||k==='CableTray'){
      const [a,b,,d]=pts,len=distance(a,b),width=distance(a,d);
      const frame=draw.local(g,a,b);
      frame.scale.z=Math.sign((b.x-a.x)*(d.y-a.y)-(b.y-a.y)*(d.x-a.x))||1;
      if(!f.route?.endWidth&&len>160&&Math.abs(distance(pts[2],d)-len)<.01&&Math.abs((b.x-a.x)*(d.x-a.x)+(b.y-a.y)*(d.y-a.y))<.01){
        const count=Math.min(30,Math.ceil(len/1100));
        for(let j=0;j<=count;j++)
          draw.box(frame,7+(len-14)*j/count,(lo+hi)/2,width/2,14,hi-lo+8,width+8,'#486c77');
      }
    }
  }
}
function buildProduct(draw,parent,design,model,floor){
  const g=group(parent);
  g.position.copy(vec(design.origin,0));g.rotation.y=-design.angle*Math.PI/180;
  const panels=[];
  const plants=parent.userData.plants;
  const garden=gardenLayout(design.panels3d);
  parent.userData.sources=panelSources(design);
  parent.userData.targets=[];
  for(const panel of design.panels3d){
    const {unit:u,drop}=panel;
    // A proposed top alone cannot determine finished height. Use it only
    // as a schematic anchor, never as a verified assembly thickness.
    const y=design.top!=null?design.top-90:design.slab-drop;
    const portion=group(g);
    portion.userData.item=model.items.find(a=>a.panel?.unit===u);
    panels.push({points:portion.userData.item.points,level:y});
    parent.userData.targets.push(...portion.userData.item.points.map(p=>vec(p,y)));
    const depth=design.top!=null?90:Math.min(drop,u.family==='CL'?135:u.family==='GR'?149:94);
    buildPanel(draw,portion,panel,y,depth);
    for(const anchor of garden.get(panel)||[]){
      plants.push(addPlanter(draw,portion,anchor,y+grilleLevel(depth),plants.length%3));
    }
  }
  const surface=ceilingSurface(floor,panels);
  if(surface){
    const ceiling=draw.mesh(parent,surface,new T.MeshStandardMaterial({color:'#f8f8f7',map:ceilingMap(floor,panels),emissiveMap:ceilingMap(floor,panels,true),roughness:.92,side:T.BackSide}));
    ceiling.userData.ceiling=true;ceiling.castShadow=false;ceiling.visible=false;
  }
}

function lightRoom(scene,draw,base,center,size,floor){
  scene.add(new T.HemisphereLight(0xfffaf4,0xe4e5ef,1.62));
  const key=new T.DirectionalLight(0xfff3de,2.05);
  key.position.copy(center).addScaledVector(new T.Vector3(.45,1.5,.65),size);
  key.target.position.copy(center);
  key.castShadow=true;
  const res=matchMedia('(pointer:coarse)').matches?1024:2048;
  key.shadow.mapSize.set(res,res);key.shadow.normalBias=3;
  key.shadow.bias=-.00018;key.shadow.radius=4.5;
  Object.assign(key.shadow.camera,{left:-size,right:size,top:size,bottom:-size,near:1,far:size*3});
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key,key.target);
  const fill=new T.DirectionalLight(0xdaeeff,.94);
  fill.position.set(-1,.6,-1);scene.add(fill);
  const span=size*1.6;
  const shadow=texture(512,(ctx,n)=>{
    ctx.fillStyle='#433321';ctx.shadowColor='#433321';ctx.shadowBlur=16;
    ctx.beginPath();
    for(const p of floor)ctx.lineTo(n*(.5+(p.x-center.x)/span),n*(.5+(p.y-center.z)/span));
    ctx.closePath();ctx.fill();
  });
  const pad=draw.mesh(base,new T.PlaneGeometry(span,span),new T.MeshBasicMaterial({map:shadow,transparent:true,opacity:.3,depthWrite:false}));
  pad.position.set(center.x,-160,center.z);pad.rotation.x=-Math.PI/2;
  return {key,fill};
}

// Aim between the visible jambs without letting an opening behind the
// camera pull the view around. Keep angles local across the +/- PI seam.
export function openingView(eye,focus,openings){
  const base=Math.atan2(eye.x-focus.x,eye.z-focus.z);
  let lo=0,hi=0,score=0;
  for(const {points} of openings){
    const angles=points.map(p=>{
      const d=Math.atan2(eye.x-p.x,eye.z-p.y)-base;
      return Math.atan2(Math.sin(d),Math.cos(d));
    });
    const left=Math.min(...angles),right=Math.max(...angles);
    if(left< -1.13||right>1.13)continue;
    lo=Math.min(lo,left);hi=Math.max(hi,right);
    score+=1+Math.min(.45,right-left);
  }
  return {az:base+(lo+hi)/2,half:(hi-lo)/2,score:score-.15*(hi-lo)};
}

export function mountRoom(dialog,plan,objects,h,design,onLost,opts={}){
  const el=id=>dialog.querySelector('#'+id),canvas=el('roomCanvas');
  const scene=new T.Scene(),camera=new T.OrthographicCamera();
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const events=new AbortController(),touches=new Map();
  const bind=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal,passive:false});
  const extra=new Set();
  let raf,observer,ui,doorFrame,stopTour,fadeFrame,wheelTimer;
  const model=inspectRoom(plan,objects,h,design);
  function dispose(){
    dialog.querySelectorAll('.day-fade').forEach(node=>node.remove());
    stopTour?.(false);cancelAnimationFrame(fadeFrame);
    el('finishedHint').hidden=true;events.abort();clearTimeout(wheelTimer);cancelAnimationFrame(raf);cancelAnimationFrame(doorFrame);observer?.disconnect();ui?.dispose();
    const resources=new Set(extra);
    scene.traverse(o=>{
      if(o.isInstancedMesh)resources.add(o);
      if(o.shadow)resources.add(o.shadow);
      if(o.geometry)resources.add(o.geometry);
      if(o.material){resources.add(o.material);if(o.material.map)resources.add(o.material.map);if(o.material.emissiveMap)resources.add(o.material.emissiveMap);}
    });
    for(const r of resources)r.dispose();
    renderer.dispose();renderer.forceContextLoss();
  }
  try{
    const draw=studio(),layers={model};
    for(const id of ['base','lid','walls','structure','services','product'])layers[id]=group(scene);
    const {floor,sides,corners,sun}=buildShell(draw,layers,plan.walls,objects,h,plan.fixtures);
    buildFeatures(draw,layers,plan,objects,h);
    const details=detailLevels([layers.floor.material.map,draw.maps.get('window')],request,events.signal);
    const spill=roomLight();
    const pattern={map:{value:layers.plaster.map},scale:{value:0}};
    spill.bind(layers.plaster,false,pattern);
    if(design)spill.bind(layers.floor.material,true);
    function variantGroup(){
      const g=group(layers.product);
      g.userData.plants=[];
      return g;
    }
    const variants=[variantGroup()];
    if(design?.panels3d?.length)buildProduct(draw,variants[0],design,model,floor);
    el('roomOmitted').hidden=!layers.omitted;
    el('roomDepthHint').hidden=!layers.thin;
    el('roomLevelHint').hidden=!design;
    const bounds=floor.flatMap(p=>[vec(p,-155),vec(p,h)]);
    const room=new T.Box3().setFromPoints(bounds),center=room.getCenter(new T.Vector3());
    const size=room.getSize(new T.Vector3()).length();
    const eye=center.clone();
    // The viewpoint grid and walk collision checks only need floor obstacles.
    const walkArea={plan,items:model.items.filter(item=>blocksWalking(item.kind))};
    const spots=[];
    let best=Infinity;
    for(let i=1;i<24;i++)for(let j=1;j<24;j++){
      const x=room.min.x+(room.max.x-room.min.x)*i/24,z=room.min.z+(room.max.z-room.min.z)*j/24;
      const delta=Math.hypot(x-center.x,z-center.z);
      if(!walkable(walkArea,{x,y:z}))continue;
      if(delta<best){best=delta;eye.set(x,Math.min(1550,h*.62),z);}
      spots.push({x,z});
    }
    const entry=eye.clone();
    // Choose viewpoints inside this room, even for notched rooms and pillars.
    const safe=spots.filter(p=>[[200,0],[-200,0],[0,200],[0,-200]].every(([a,b])=>walkable(walkArea,{x:p.x+a,y:p.z+b})));
    const seats=safe.length?safe:spots;
    const views=[],targets=variants[0].userData.targets||[];
    const focus=targets.length?new T.Box3().setFromPoints(targets).getCenter(new T.Vector3()):entry.clone();
    if(!targets.length)focus.y=Math.min(h*.46,entry.y);
    for(const [a,b] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
      const x=center.x+(room.max.x-center.x)*a*.86,z=center.z+(room.max.z-center.z)*b*.86;
      const candidate=seats.reduce((v,p)=>!v||Math.hypot(p.x-x,p.z-z)<Math.hypot(v.x-x,v.z-z)?p:v,null);
      if(candidate&&!views.includes(candidate))views.push(candidate);
    }
    if(!targets.length){
      const openings=model.items.filter(a=>a.opening&&!a.reason&&!a.f.openSide);
      for(const v of views)v.frame=openingView(v,focus,openings);
      // Rotate the list without changing the order of the corner tour.
      const best=views.reduce((i,v,j)=>v.frame.score>views[i].frame.score?j:i,0);
      views.push(...views.splice(0,best));
    }
    // Start with a centred composition along the room axis. The
    // corner control then cycles through the remaining walkable viewpoints.
    const panelSize=new T.Box3().setFromPoints(targets).getSize(new T.Vector3());
    const portrait=canvas.clientWidth<canvas.clientHeight;
    const alongX=portrait?panelSize.x>panelSize.z:panelSize.x<panelSize.z;
    // Look up near the product centre. A small setback shows the trim
    // without stretching the nearest panel across a phone screen.
    const setback=Math.min(440,(alongX?panelSize.x:panelSize.z)*.1);
    const firstView=variants[0].userData.plants?.length?0:-1;
    const hero=targets.length&&seats.length?seats.reduce((v,p)=>{
      const cross=alongX?p.z-focus.z:p.x-focus.x;
      const distance=alongX?p.x-focus.x:p.z-focus.z;
      const score=Math.abs(cross)*2+Math.abs(distance-setback);
      return !v||score<v.score?{p,score}:v;
    },null).p:null;
    let photo=false,viewIndex=-1,photoScale=null;
    // Start the walk looking into the room. Stay on the same floor position
    // when looking up so the user can check the ceiling from the doorway.
    function enterRoom(index){
      if(!views.length)return;
      viewIndex=index%views.length;
      const p=views[viewIndex];
      eye.set(p.x,entry.y,p.z);
      const dx=p.x-focus.x,dz=p.z-focus.z;
      preset(Math.atan2(dx,dz),targets.length?-.145:-.045,true);
    }
    // Compute the angle from the measured panel corners in camera space.
    // Cache it for a shot so dragging, zooming and comparing remain independent.
    function fitPhoto(subject=targets){
      if(!subject.length)return null;
      const sin=Math.sin(az),cos=Math.cos(az);
      const points=subject.map(v=>{
        const x=v.x-eye.x,z=v.z-eye.z;
        return {right:x*cos-z*sin,forward:-x*sin-z*cos,up:v.y-eye.y};
      });
      const angles=points.map(p=>Math.atan2(p.up,p.forward));
      tilt=-clamp((Math.min(...angles)+Math.max(...angles))/2,.14,Math.PI/2);
      const ct=Math.cos(tilt),st=Math.sin(tilt);
      let xs=0,ys=0;
      for(const p of points){
        const depth=p.forward*ct-p.up*st;
        if(depth<=5)return null;
        xs=Math.max(xs,Math.abs(p.right)/depth);
        ys=Math.max(ys,Math.abs(p.up*ct+p.forward*st)/depth);
      }
      return {xs,ys};
    }
    function corner(index){
      if(!views.length)return;
      viewIndex=index<0?-1:index%views.length;
      const p=viewIndex<0?hero:views[viewIndex];
      eye.set(p.x,entry.y,p.z);
      const dx=p.x-focus.x,dz=p.z-focus.z;
      const pitch=-Math.atan2(focus.y-entry.y,Math.hypot(dx,dz));
      // Keep verticals straight for interior photos. Tilt freely when
      // inspecting a ceiling or looking around in walk mode.
      if(p.frame)preset(p.frame.az,0);
      else preset(viewIndex<0?(alongX?Math.PI/2:0):Math.atan2(dx,dz),Math.max(-1.36,pitch*1.24));
      // Include hanging foliage in the camera framing only. Keep the
      // surveyed ceiling extent and panel focus unchanged.
      const frame=targets.slice();
      for(const plant of variants[0].userData.plants){
        if(!plant.visible)continue;
        const centre=plant.getWorldPosition(new T.Vector3());
        for(const dx of [-200,200])for(const dz of [-200,200]){
          frame.push(centre.clone().add(new T.Vector3(dx,-660,dz)));
        }
      }
      photo=true;photoScale=fitPhoto(frame);
    }
    // Aim at one actual bay, from a walkable spot slightly off-axis.
    // Work in the design's local frame first so angled surveys stay aligned.
    function closeUp(){
      const panel=design.panels3d[0],b=panel.bays[0];
      const a=design.angle*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
      const level=design.top!=null?design.top-90:design.slab-panel.drop;
      const world=(x,z)=>new T.Vector3(design.origin.x+c*x-s*z,level,design.origin.y+s*x+c*z);
      const pot=variants[variant]?.userData.plants?.find(g=>g.visible);
      if(pot&&variant===0){
        const {x,y,z}=pot.position,mid=world(x,z);
        const desired=world(x+(x<panel.unit.x+panel.unit.w/2?1:-1)*1260,z+890);
        const distance=p=>Math.hypot(p.x-desired.x,p.z-desired.z);
        const p=seats.reduce((best,p)=>distance(p)<distance(best)?p:best);
        eye.set(p.x,entry.y,p.z);
        preset(Math.atan2(p.x-mid.x,p.z-mid.z),-.7);
        const frame=[];
        for(const dx of [-350,350])for(const dz of [-350,350])for(const h of [y-670,level+185]){
          const v=world(x+dx,z+dz);v.y=h;frame.push(v);
        }
        photo=true;photoScale=fitPhoto(frame);return;
      }
      const mid=world(b.x+b.w/2,b.y+b.h/2);
      const subject=[[0,0],[1,0],[1,1],[0,1]].map(([i,j])=>world(b.x-70+i*(b.w+140),b.y-70+j*(b.h+140)));
      const desired=world(b.x+b.w*.5+600,b.y+b.h*.5+610);
      const p=seats.reduce((best,p)=>Math.hypot(p.x-desired.x,p.z-desired.z)<
        Math.hypot(best.x-desired.x,best.z-desired.z)?p:best);
      eye.set(p.x,entry.y,p.z);
      preset(Math.atan2(p.x-mid.x,p.z-mid.z),-1);
      photo=true;photoScale=fitPhoto(subject);
    }
    el('orbitInside').disabled=!Number.isFinite(best);
    const lens=new T.PerspectiveCamera(94,1,5,size*4);
    const {key,fill}=lightRoom(scene,draw,layers.base,center,size,floor);
    const studioKey=key.position.clone();
    // Supersample thin glazing bars up to a fixed budget, including on 1x displays.
    const desiredRatio=matchMedia('(pointer:coarse)').matches?1.75:clamp(devicePixelRatio,1.5,2);
    let movingQuality=0,walker,lookTween,returnLens;
    const advance=floorMotion(walkArea);
    const pace=pacing(matchMedia('(pointer:coarse)').matches);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let router,trip,face,previousPose;
    function cancelTrip(){
      if(!trip)return;
      trip=null;ui?.map.path(null);
    }
    function visit(point){
      if(stopTour||api.compare||!Number.isFinite(best))return false;
      const from=inside?eye:previousPose?.inside?previousPose:entry;
      router??=floorRouter(walkArea,floor);
      const path=router.route({x:from.x,y:from.z},{x:point.x,y:point.y});
      if(!path){ui.map.blocked();return false;}
      if(face||selected?.kind==='Wall')ui.choose(null);
      cancelTrip();
      if(!inside){eye.copy(entry);preset(az,0,true);}
      walker.stop();manualLook();
      trip={step:journey(path,az,reduced.matches),tilt,zoom,start:null};
      ui.map.path(path);request();return true;
    }
    function stepTrip(now){
      const p=trip.step(now);
      trip.start??=now;
      const t=p.done?1:clamp((now-trip.start)/420,0,1);
      const blend=t*t*(3-2*t);
      eye.x=p.x;eye.z=p.y;az=p.az;
      tilt=trip.tilt*(1-blend)+.085*blend;
      zoom=trip.zoom+(1-trip.zoom)*blend;
      if(p.done)cancelTrip();
    }
    function leaveFace(restore=false){
      if(!face)return;
      if(restore&&previousPose){
        ({az,tilt,zoom,panX,panY,inside,photo,viewIndex,photoScale}=previousPose);
        eye.set(previousPose.x,entry.y,previousPose.z);
        el('orbitInside').setAttribute('aria-pressed',String(inside));
      }
      face=previousPose=null;ui?.focusFitting(null);api.update();
    }
    function faceWall(index,point){
      const frame=wallFrame(plan.walls,index);
      if(!frame||stopTour||api.compare)return;
      if(api.present&&inside){
        const target=Math.atan2(eye.x-frame.x,eye.z-frame.y);
        const from={az,tilt,zoom,fov:lens.fov};
        cancelTrip();walker.stop();returnLens=photoScale=null;
        if(reduced.matches){az=target;tilt=0;zoom=1;lookTween=null;}
        else lookTween={from,turn:Math.atan2(Math.sin(target-az),Math.cos(target-az)),to:0,start:performance.now(),t:0};
        request();return;
      }
      previousPose??=api.pose();
      cancelTrip();walker?.stop();lookTween=returnLens=null;
      inside=photo=false;photoScale=null;
      el('orbitInside').setAttribute('aria-pressed','false');
      face={...frame,index,point};ui?.focusFitting(point);
      az=frame.az;tilt=0;zoom=1;panX=panY=0;
      if(!reduced.matches)canvas.animate([{opacity:.76},{opacity:1}],{duration:180,easing:'ease-out'});
      api.update();
    }
    bind(window,'blur',cancelTrip);
    bind(document,'visibilitychange',cancelTrip);
    const canWalk=()=>inside&&!stopTour&&!dialog.classList.contains('cutting')&&dialog.open&&
      !dialog.querySelector('.room-studio:not([hidden])');
    function manualLook(){
      cancelTrip();
      if(photoScale||lookTween)returnLens={fov:lens.fov,start:performance.now()};
      photoScale=null;lookTween=null;
    }
    const walk=(side,forward)=>{
      manualLook();
      advance(eye,az,side,forward);
    };
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    let shadowState='';
    camera.near=1;camera.far=size*5;
    // Prefer an angle that exposes doors and windows rather than cutting them away.
    const score=a=>sides.reduce((s,w)=>s-w.score*(w.nx*Math.sin(a)+w.nz*Math.cos(a)),0);
    const front=sides.find(s=>s.wall===opts.eptWall);
    const start=front?Math.atan2(-front.nx,-front.nz):[-.64,.64,Math.PI-.64,Math.PI+.64].sort((a,b)=>score(b)-score(a))[0];
    const firstTilt=front ? .18:opts.eptWall==='floor'?1.24:opts.eptWall==='ceiling'||opts.ceiling?-1.18:.59;
    let az=start,tilt=firstTilt,zoom=1,panX=0,panY=0,inside=false;
    let lastBelow,selected,variant=0,doorProgress=0;
    for(const map of draw.maps.values())if(map)extra.add(map);
    const floors={oak:layers.floor.material.map},highlight=new T.MeshStandardMaterial({color:'#f6b83a',emissive:'#634314'});
    extra.add(highlight);extra.add(floors.oak);
    const tones={Beam:'#e8e1d5',Column:'#d5cfc2',Partition:'#e2d9c8',Girder:'#d4ccba',SunkenSlab:'#e3dbce',Duct:'#a8b4b7'};
    const all=[],hinges=[],ghosts=[],ceilings=[];
    function register(parent,owner,planter=false){
      planter=planter||!!parent.userData.planter;
      owner=parent.userData.item||owner;
      if(parent.userData.ceiling)ceilings.push(parent);
      if(parent.userData.door)hinges.push(parent);
      if(parent.userData.ghost)ghosts.push(parent);
      if(parent.isMesh&&owner){
        const normal=parent.material;
        extra.add(normal);if(normal.map)extra.add(normal.map);
        for(const map of normal.userData.diffuser||[])extra.add(map);
        let finish=normal;
        if(tones[owner.kind]&&normal.color.getHexString()===colors[owner.kind]?.slice(1)){
          finish=normal.clone();finish.color.set(tones[owner.kind]);extra.add(finish);
        }
        // Selecting a panel should not paint its decorative leaves solid yellow.
        if(!planter)all.push({mesh:parent,owner,normal,finish});
        parent.userData.owner=owner;
      }
      for(const child of parent.children)register(child,owner,planter);
    }
    register(scene);
    const draft=design?.review||design?.top!=null||layers.omitted||model.items.some(i=>i.status==='bad'||i.status==='review'&&!i.panel);
    const sky=scene.children.find(n=>n.isHemisphereLight);
    const ray=new T.Raycaster();
    let floorFinish='oak',requestedFloor='oak';
    const conflict=new T.MeshStandardMaterial({color:'#cf3826',emissive:'#5b1107'});
    const seeThrough=new T.MeshBasicMaterial({color:'#8fbbae',transparent:true,opacity:.17,depthWrite:false});
    extra.add(conflict);extra.add(seeThrough);
    let power=1;
    function positionDoors(progress){
      doorProgress=progress;
      for(const g of hinges){
        const {slide,x,leaf,sign,out}=g.userData.door;
        if(slide){g.position.x=x+sign*leaf*.46*progress;g.position.z=-46+sign*26*progress;}
        else g.rotation.y=(out?1:-1)*sign*progress*1.38;
      }
    }
    const api={
      hasDoors:hinges.length>0,
      visit,cancelTrip,faceWall,obstacles:walkArea.items,
      back:()=>leaveFace(true),facing:()=>face?.index,
      setTime(time,transition=false,redraw=true){
        const previous=[];
        if(transition&&time!==api.time&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
          // Blend two still frames instead of rebuilding the shadows on every animation tick.
          drawFrame();
          for(const source of [canvas,api.compare].filter(Boolean)){
            source.parentNode.querySelector(':scope > .day-fade')?.remove();
            const copy=document.createElement('canvas');
            copy.width=source.width;copy.height=source.height;copy.className='day-fade';
            copy.getContext('2d').drawImage(source,0,0);
            source.after(copy);previous.push(copy);
          }
        }
        api.time=time;api.day=time==='day'||time==='morning';api.update(redraw);
        if(previous.length){
          drawFrame();
          for(const copy of previous){
            copy.animate([{opacity:1},{opacity:0}],{duration:520,easing:'ease-in-out'}).onfinish=()=>copy.remove();
          }
        }
      },
      day:true,time:'day',lights:true,brightness:1,doors:false,present:false,xray:false,
      planterFinish:'coir',hasPlanters:()=>!!variants[variant]?.userData.plants?.length,
      curtains:false,hasWindows:layers.curtains.length>0,
      ceilingStamp,panorama,tour,stop:()=>stopTour?.(false),
      wall(kind){
        layers.plaster.color.set(({sage:'#b5c4b9',sand:'#e1cebc',mist:'#cdd9e3'})[kind]||'#faf7f4');
        pattern.scale.value=kind==='oak'?480:kind==='paper'?1024:0;
        if(pattern.scale.value){
          const map=draw.map('wall-'+kind,()=>wallFinish(kind));
          extra.add(map);pattern.map.value=map;
        }
        request();
      },
      fade(on){
        cancelAnimationFrame(fadeFrame);
        api.lights=on;
        const start=performance.now(),from=power,to=on?api.brightness:0;
        const step=now=>{
          const t=clamp((now-start)/280,0,1);
          power=from+(to-from)*t*t*(3-2*t);api.update();
          if(t<1)fadeFrame=requestAnimationFrame(step);
        };
        fadeFrame=requestAnimationFrame(step);
      },
      dim(n){
        cancelAnimationFrame(fadeFrame);
        api.brightness=n;power=api.lights?n:0;api.update();
      },
      hasCorners:views.length>0,closeUp:hero?closeUp:null,
      corner:()=>inside?enterRoom(viewIndex+1):corner(viewIndex+1),
      compare:null,redraw:request,
      pose:()=>({az,tilt,zoom,panX,panY,inside,photo,viewIndex,photoScale,x:eye.x,z:eye.z}),
      highlight(item){selected=item;api.update();},
      update(redraw=true){
        for(const {mesh,owner,normal,finish} of all){
          const hit=!api.present&&selected?.checks.some(c=>c.status==='bad'&&(c.a===owner||c.b===owner));
          mesh.material=owner===selected&&!(face&&owner.kind==='Wall')?highlight:hit?conflict:api.present?finish:
            api.xray&&!face&&owner.kind==='Wall'?seeThrough:normal;
          if(normal.userData.diffuser){
            normal.map=normal.userData.diffuser[power<=.01?2:api.day?0:1];
            const tint={morning:'#fff0d5',day:'#f5faff',sunset:'#ffcc91',night:'#ffdfb9'}[api.time];
            normal.color.set(power<=.01?'#ffffff':tint).multiplyScalar(power<=.01?1:.11+.89*power);
          }
          if(normal.userData.reveal){
            normal.userData.reveal.value.set(api.day?'#91b9e6':'#ffc074').multiplyScalar(power);
          }
          if(normal.userData.window)normal.color.set(({morning:'#ffe4c3',day:'#ffffff',sunset:'#ff9d6d',night:'#455478'})[api.time]);
        }
        for(const ceiling of ceilings){
          ceiling.material.emissive.set(api.day?'#c6e1fc':'#ffbf7d').multiplyScalar(power*(api.day?.52:.53));
        }
        for(const plant of variants[variant]?.userData.plants||[]){
          setPlanterFinish(plant,api.planterFinish);
        }
        for(const curtain of layers.curtains)curtain.visible=api.present&&api.curtains;
        for(const ghost of ghosts)ghost.visible=!api.present;
        sky.color.set(api.day?'#faf7f4':'#b2c5ed');
        if(redraw)request();
      },
      async floor(type){
        requestedFloor=type;
        if(!floors[type]){
          await loadSample(type==='tile'?'interior_tiles':'Marble001');
          if(events.signal.aborted||requestedFloor!==type)return;
        }
        floorFinish=type;
        const map=floors[type]??=stone(type);
        extra.add(map);layers.floor.material.map=map;request();
      },
      variant(index){
        if(index>0&&!variants[index]){
          const other=opts.alternatives[index-1].build();
          const g=variants[index]=variantGroup();
          buildProduct(draw,g,other,inspectRoom(plan,objects,h,other),floor);
          register(g);
        }
        variant=index;variants.forEach((g,i)=>g.visible=i===index);
        api.update();
      },
      swing(){
        cancelAnimationFrame(doorFrame);
        const from=doorProgress,to=Number(api.doors),then=performance.now();
        const animate=now=>{
          const p=clamp((now-then)/340,0,1);
          positionDoors(from+(to-from)*p*p*(3-2*p));
          request();
          if(p<1)doorFrame=requestAnimationFrame(animate);
        };
        doorFrame=requestAnimationFrame(animate);
      },
      lookUp(){
        cancelTrip();walker.stop();returnLens=null;
        const from={az,tilt,zoom,fov:lens.fov};
        if(tilt<-.32){
          tilt=targets.length?-.145:-.045;
          photoScale=null;
        }else{
          // With no visible product, frame the whole surveyed ceiling, including
          // perimeter beams. The eye stays at the user's current floor position.
          const panels=layers.product.visible&&variants[variant]?.userData.targets;
          const subject=panels?.length?panels:floor.map(p=>vec(p,h));
          if(subject.length){
            const aim=new T.Box3().setFromPoints(subject).getCenter(new T.Vector3());
            const dx=eye.x-aim.x,dz=eye.z-aim.z;
            if(Math.hypot(dx,dz)>100)az=Math.atan2(dx,dz);
            photoScale=fitPhoto(subject);
          }
          if(!photoScale)tilt=-Math.PI/2;
        }
        zoom=1;
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
          const turn=Math.atan2(Math.sin(az-from.az),Math.cos(az-from.az));
          lookTween={from,turn,to:tilt,start:performance.now(),t:0};
          ({az,tilt,zoom}=from);
        }
        request();
      },
      daylightFrames:progress=>clientFrames(canvas.clientWidth,canvas.clientHeight,progress,true),
      capture(forQuote,withTour=false,progress){
        if(api.compare||forQuote&&!eligible())return false;
        details.full();
        drawFrame();
        const width=canvas.clientWidth,height=canvas.clientHeight;
        const ratio=Math.min((forQuote?1500:2560)/Math.max(width,height),Math.sqrt(3400000/(width*height)));
        const shot=document.createElement('canvas');
        shot.width=Math.round(width*ratio);shot.height=Math.round(height*ratio)+32;
        const ctx=shot.getContext('2d');
        ctx.fillStyle='#f5f4ef';ctx.fillRect(0,0,shot.width,shot.height);
        // Keep the CSS camera framing, but render stills at export resolution
        // rather than stretching a small phone screenshot.
        const previous=renderer.getPixelRatio();
        try{
          renderer.setDrawingBufferSize(width,height,ratio);
          renderRoom(width,height);
          ctx.drawImage(canvas,0,0,shot.width,shot.height-32);
        }finally{renderer.setDrawingBufferSize(width,height,previous);drawFrame();}
        ctx.fillStyle='#295245';ctx.font='13px sans-serif';
        const caption=(draft?'DRAFT · ':'')+(variant?'Comparison':'Illustration')+(el('finishedHint').hidden?'':' · Ceiling preview');
        ctx.fillText(caption+(shot.width>440?' · Verify dimensions on plan':''),10,shot.height-11,shot.width-20);
        const url=shot.toDataURL('image/jpeg',.91);
        if(forQuote){
          const tour=withTour?panorama():undefined;
          return clientFrames(width,height,progress).then(preview=>{
            if(!preview)return false;
            opts.attach(url,tour,preview);return true;
          });
        }
        else{const a=document.createElement('a');a.download='Room-view.jpg';a.href=url;a.click();}
        return true;
      }
    };
    // Export only paired JPEG views at the current camera, never the
    // editable survey. Restore the live scene before every yield or cancel.
    async function clientFrames(width,height,progress,video=false){
      details.full();
      walker.stop();lookTween=null;
      cancelAnimationFrame(doorFrame);cancelAnimationFrame(fadeFrame);
      positionDoors(Number(api.doors));power=api.lights?api.brightness:0;
      const initial=api.time,frames=[],count=hours.length*(hinges.length&&!video?2:1);
      const limit=Math.floor(960000/(2*count)),ratio=Math.min(video?2:1.6,(video?1280:920)/Math.max(width,height));
      const out=document.createElement('canvas'),ctx=out.getContext('2d');
      out.width=Math.round(width*ratio);out.height=Math.round(height*ratio);
      try{
        for(let i=0;i<count;i++){
          if(!progress(i+1,count))return null;
          await new Promise(resolve=>requestAnimationFrame(resolve));
          if(!progress(i+1,count))return null;
          const prev=renderer.getPixelRatio();
          try{
            renderer.setDrawingBufferSize(width,height,ratio);
            positionDoors(video?Number(api.doors):Number(i>=hours.length));
            // Both views are rendered explicitly. Avoid a third full-size paint.
            api.setTime(hours[i%hours.length][0],false,false);
            for(const visible of [false,true]){
              layers.product.visible=visible;
              renderRoom(width,height);
              ctx.fillStyle='#f5f4ef';ctx.fillRect(0,0,out.width,out.height);
              ctx.drawImage(canvas,0,0,out.width,out.height);
              if(video){
                const frame=document.createElement('canvas');
                frame.width=out.width;frame.height=out.height;
                frame.getContext('2d').drawImage(out,0,0);
                frames.push(frame);continue;
              }
              let jpeg;
              for(const quality of [.83,.68,.51,.36]){
                jpeg=out.toDataURL('image/jpeg',quality);
                if(jpeg.length<=limit)break;
              }
              if(jpeg.length>limit){
                const small=document.createElement('canvas');
                small.width=Math.ceil(out.width*.62);small.height=Math.ceil(out.height*.62);
                small.getContext('2d').drawImage(out,0,0,small.width,small.height);
                jpeg=small.toDataURL('image/jpeg',.56);
              }
              if(jpeg.length>limit||!jpeg.startsWith('data:image/jpeg;'))throw Error('Preview too large');
              frames.push(jpeg);
            }
          }finally{
            renderer.setDrawingBufferSize(width,height,prev);
            layers.product.visible=true;positionDoors(Number(api.doors));api.setTime(initial,false,false);
          }
        }
      }finally{if(dialog.open&&canvas.isConnected)drawFrame();}
      return {frames,index:hours.findIndex(([key])=>key===initial),open:api.doors};
    }
    // Both exports use the live measured model. Always put the renderer back
    // at its previous resolution and pose, even if a browser rejects export.
    function offscreen(w,h,paint){
      const size=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio(),wasPhoto=photo;
      const old=eye.clone(),visible=[...Object.values(layers),...variants[0].userData.plants]
        .filter(o=>o?.isObject3D).map(o=>[o,o.visible]);
      try{
        renderer.setDrawingBufferSize(w,h,1);
        const out=document.createElement('canvas');out.width=w;out.height=h;
        paint(out,out.getContext('2d'));
        return out;
      }finally{
        for(const [obj,on] of visible)obj.visible=on;
        eye.copy(old);photo=wasPhoto;
        renderer.setDrawingBufferSize(size.x,size.y,ratio);
        shadowState='';drawFrame();
      }
    }
    function panorama(){
      details.full();
      if(!seats.length||!eligible())return;
      const n=640;
      const out=offscreen(n,n,(out,ctx)=>{
        out.width=n*3;out.height=n*2;
        if(!inside&&!photo)eye.copy(entry);
        photo=true;renderRoom(n,n);
        const cam=new T.PerspectiveCamera(90,1,5,size*4);cam.position.copy(eye);
        faces.forEach(([forward,up],i)=>{
          cam.up.set(...up);cam.lookAt(eye.clone().add(new T.Vector3(...forward)));
          renderer.render(scene,cam);
          ctx.drawImage(canvas,i%3*n,Math.floor(i/3)*n);
        });
      });
      for(const quality of [.85,.72,.55,.38]){
        const data=out.toDataURL('image/jpeg',quality);
        if(data.startsWith('data:image/jpeg;')&&data.length<=720000)return data;
      }
      throw Error('Panorama too large');
    }
    function ceilingStamp(){
      // Use the measured frame axes, not the screen axes. Otherwise a
      // rotated rectangular survey gets empty triangles at all four corners.
      const theta=design.angle*Math.PI/180,co=Math.cos(theta),si=Math.sin(theta);
      const box=new T.Box3().setFromPoints(floor.map(p=>new T.Vector3(p.x*co+p.y*si,0,p.y*co-p.x*si)));
      const mid=box.getCenter(new T.Vector3());
      const {x,z}=box.getSize(new T.Vector3()),scale=1800/Math.max(x,z);
      return offscreen(Math.max(1,Math.round(x*scale)),Math.max(1,Math.round(z*scale)),(out,ctx)=>{
        photo=true;renderRoom(out.width,out.height);
        for(const layer of ['base','walls','services','structure','lid'])layers[layer].visible=false;
        for(const mesh of ceilings)mesh.visible=false;
        // The site photo projects one flat plane. Hanging objects would be distorted.
        for(const plant of variants[0].userData.plants)plant.visible=false;
        const cam=new T.OrthographicCamera(-x/2,x/2,z/2,-z/2,1,size*4);
        cam.position.set(mid.x*co-mid.z*si,-size,mid.x*si+mid.z*co);
        cam.up.set(-si,0,co);cam.lookAt(cam.position.x,0,cam.position.z);
        renderer.render(scene,cam);ctx.drawImage(canvas,0,0);
      });
    }
    function tour(record,done){
      details.full();
      if(stopTour||!seats.length||api.compare)return;
      cancelTrip();leaveFace(true);
      const previous=api.pose(),seat=views[0]||entry;
      const endVideo=record?startVideo(canvas):null;
      const aim=variants[variant]?.userData.targets;
      const target=aim?.length?new T.Box3().setFromPoints(aim).getCenter(new T.Vector3()):focus;
      const initial=Math.atan2(seat.x-target.x,seat.z-target.z);
      // Follow only a clear stretch of floor. In small or obstructed rooms
      // pan from the first safe viewpoint instead of crossing a partition.
      let travel=0;
      for(let n=25;n<=1100;n+=25){
        const x=seat.x-n*Math.sin(initial),y=seat.z-n*Math.cos(initial);
        if(![[0,0],[140,0],[-140,0],[0,140],[0,-140]].every(([u,v])=>walkable(walkArea,{x:x+u,y:y+v})))break;
        travel=n;
      }
      walker.stop();lookTween=returnLens=null;photo=true;inside=false;photoScale=null;zoom=1;
      let frame,start;
      const ease=v=>{const p=clamp(v,0,1);return p*p*(3-2*p);};
      stopTour=save=>{
        cancelAnimationFrame(frame);endVideo?.(save);
        ({az,tilt,zoom,panX,panY,inside,photo,viewIndex,photoScale}=previous);
        eye.set(previous.x,entry.y,previous.z);stopTour=null;done();request();
      };
      function tick(now){
        start??=now;
        const t=clamp((now-start)/13000,0,1),d=travel*ease(t*2.3);
        eye.set(seat.x-d*Math.sin(initial),entry.y,seat.z-d*Math.cos(initial));
        az=initial-.42+.42*ease(t*3)+TAU*ease((t-.49)/.51);
        const look=-Math.atan2(Math.max(0,target.y-eye.y),Math.hypot(eye.x-target.x,eye.z-target.z));
        tilt=-.055+((aim?.length?look:-.55)+.055)*ease((t-.15)/.32)*(1-ease((t-.55)/.39));
        drawFrame();
        if(t===1)stopTour(true);else frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    }
    const pendingPipes=model.items.some(i=>i.pipeIssue);
    const eligible=()=>!pendingPipes&&variant===0&&layers.product.visible&&layers.walls.visible&&layers.services.visible&&layers.structure.visible;
    if(opts.resume){
      const pose=opts.resume.pose;
      ({az,tilt,zoom,panX,panY,inside,photo,viewIndex,photoScale}=pose);
      if(walkable(walkArea,{x:pose.x,y:pose.z}))eye.set(pose.x,eye.y,pose.z);
    }
    if(opts.ceiling&&!opts.resume&&hero)corner(firstView);
    el('orbitInside').setAttribute('aria-pressed',String(inside));
    let bufferWidth=0,bufferHeight=0;
    function resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h){ui?.paint();return;}
      const ratio=pixelRatio(w,h,desiredRatio,movingQuality);
      if(bufferWidth!==w||bufferHeight!==h||renderer.getPixelRatio()!==ratio){
        renderer.setDrawingBufferSize(w,h,ratio);
        bufferWidth=w;bufferHeight=h;
      }
      drawFrame();
    }
    function drawFrame(){
      const w=canvas.clientWidth,height=canvas.clientHeight;
      if(!w||!height)return;
      ui?.sync(inside,eligible(),variant===0&&layers.product.visible,variant>=0&&layers.product.visible,tilt<-.32);
      const cut=dialog.classList.contains('cutting');
      if(cut||stopTour||api.compare)cancelTrip();
      details.view(inside||photo||zoom>1.4||!!face||!!stopTour||!!api.compare);
      ui?.map.update(inside,eye,az,face?.index,cut||!!stopTour||!!api.compare||api.present&&!inside);
      // The wipe is a cached rendering at precisely the same camera pose.
      // Moving its divider needs no WebGL calls. Never use it for export.
      if(api.compare){
        const buffer=api.compare;
        if(buffer.width!==canvas.width||buffer.height!==canvas.height){
          buffer.width=canvas.width;buffer.height=canvas.height;
        }
        const context=buffer.getContext('2d');
        const visible=layers.product.visible;
        try{
          layers.product.visible=false;
          renderRoom(w,height);
          context.clearRect(0,0,buffer.width,buffer.height);
          context.drawImage(canvas,0,0);
        }finally{
          layers.product.visible=visible;
        }
      }
      renderRoom(w,height,movingQuality&&!api.compare&&!stopTour);
    }
    const outside={morning:0xffedd8,day:0xeff6ff,sunset:0xe1a480,night:0x354259};
    function renderView(camera,motion){
      // Only swap visible decorative meshes during the render call. Picking,
      // shadow passes, comparisons and exports use the original geometry.
      const plants=motion&&layers.product.visible&&!renderer.shadowMap.needsUpdate&&variants[variant]?.userData.plants;
      const swapped=[];
      try{
        if(plants)for(const plant of plants){
          if(!plant.visible)continue;
          for(const mesh of plant.children){
            if(!mesh.userData.motion)continue;
            const light=mesh.userData.motion();
            extra.add(light);
            swapped.push([mesh,mesh.geometry]);
            mesh.geometry=light;
          }
        }
        paintView(camera);
      }finally{
        for(const [mesh,full] of swapped)mesh.geometry=full;
      }
    }
    function paintView(camera){
      // An open door should not reveal the white preview UI after sunset.
      if(camera===lens&&layers.walls.visible)renderer.setClearColor(outside[api.time],1);
      try{renderer.render(scene,camera);}
      finally{renderer.setClearColor(0,0);}
      if(!selected||!(selected.lo>0)||selected.kind==='Wall')return ui?.mark();
      const anchor=new T.Vector3(selected.cx,selected.lo,selected.cy);
      ui?.mark(anchor.clone().project(camera),anchor.setY(0).project(camera));
    }
    function renderRoom(w,height,motion=false){
      if(dialog.classList.contains('cutting')){ui?.paint();return;}
      const x=Math.sin(az),z=Math.cos(az),ct=Math.cos(tilt);
      const dir=new T.Vector3(x*ct,Math.sin(tilt),z*ct);
      const interior=inside||photo,below=tilt<0||interior;
      const finished=below&&api.present&&layers.walls.visible&&layers.product.visible&&variant>=0&&!!variants[variant]?.children.some(c=>c.userData.ceiling);
      const glowing=power>.01&&variant>=0&&layers.product.visible&&!!variants[variant]?.userData.sources?.length;
      const sheen=interior?(floorFinish==='marble'?.29:floorFinish==='tile'?.15:.095):0;
      spill.update(glowing?variants[variant].userData.sources:[],api.day,sheen,power);
      for(const mesh of ceilings)mesh.visible=finished;
      el('finishedHint').hidden=!finished;
      layers.base.visible=!below||interior;
      layers.lid.visible=below;
      for(const mark of layers.planeMarks)mark.visible=layers.services.visible;
      for(const side of sides){
        side.g.visible=face?side.wall===face.index:interior||side.nx*x+side.nz*z<.001||ct<.001;
        for(const mark of side.marks)mark.visible=layers.services.visible;
      }
      for(const {corner,s,prev} of corners)corner.visible=s.g.visible&&prev.g.visible;
      // Reuse the existing shadow camera. Sunlight enters through the
      // surveyed opening and is blocked by its frame, walls and services.
      const daylight=!!(sun&&interior&&api.time!=='night'&&layers.walls.visible);
      key.position.copy(studioKey);
      key.position.y=center.y+(below?-1.5:1.5)*size;
      key.intensity=(below?(glowing?1.25:1.55):1.92)*(api.day?1:glowing?.32:.16);
      sky.intensity=api.day?(interior?1.56:1.68):(glowing?.51:.34);
      sky.groundColor.set(api.day?'#f8f2eb':glowing?'#ffe1bf':'#a2b6da');
      fill.intensity=api.day?.76:.26;
      // Let the actual panels cast the shadow. A painted silhouette at slab
      // height peeks out behind suspended units when viewed at an angle.
      key.shadow.intensity=below?(design ? .08 : .27):.64;
      key.color.set(({morning:'#ffdfac',day:'#fff8ee',sunset:'#ff955c',night:'#fff3de'})[api.time]);
      layers.slab.castShadow=daylight;
      if(daylight){
        const beam=sun.clone();
        if(api.time==='morning')beam.y*=.64;
        if(api.time==='sunset')beam.y*=.45;
        key.position.copy(center).addScaledVector(beam.normalize(),size*1.7);
        key.intensity=2.45;key.shadow.intensity=.93;
        sky.intensity=2.02;sky.color.set('#eaf3ff');sky.groundColor.set('#ffefd9');
        fill.intensity=.45;
      }else if(api.day)sky.color.set('#faf7f4');
      if(api.time==='sunset'){
        sky.color.set('#ffd9c3');sky.groundColor.set('#ffceb3');
        sky.intensity=glowing?1.04:.72;fill.intensity=.28;
      }else if(api.time==='morning')sky.color.set('#fff1dc');
      if(lastBelow!==below){
        layers.base.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=!below;});
        lastBelow=below;
      }
      // Reuse the shadow map while the visible geometry is unchanged.
      const state=[face?.index,below,interior,daylight,api.time,api.curtains,api.planterFinish,api.xray,variant,doorProgress,layers.walls.visible,layers.services.visible,layers.structure.visible,
        layers.product.visible,api.present,selected?.id,sides.map(s=>+s.g.visible).join('')].join('/');
      if(state!==shadowState){renderer.shadowMap.needsUpdate=true;shadowState=state;}
      if(face){
        // The selected wall and its actual children (sash, door, EPT plates).
        // Other geometry cannot occlude the elevation in a narrow or L room.
        const wall=plan.walls[face.index],p=face.point;
        const off=p?face.wind*(p.run-wall.length/2):0;
        const target=new T.Vector3(face.x+z*off,p?p.bottom+p.height/2:h/2,face.y-x*off);
        camera.position.copy(target).addScaledVector(dir,size*2);
        camera.up.set(0,1,0);camera.lookAt(target);
        const width=p?Math.max(500,p.width*3):wall.length+140;
        const high=p?Math.max(500,p.height*3):h+110;
        const scale=Math.max(width/w,high/Math.max(height*.64,height-116))*1.07/zoom;
        camera.left=(-w/2-panX)*scale;camera.right=(w/2-panX)*scale;
        camera.top=(height/2+panY)*scale;camera.bottom=(-height/2+panY)*scale;
        camera.updateProjectionMatrix();
        const hidden=[layers.base,layers.lid,layers.structure,layers.services,layers.product].filter(g=>g.visible);
        for(const g of hidden)g.visible=false;
        try{renderView(camera,false);}finally{for(const g of hidden)g.visible=true;}
        return;
      }
      if(interior){
        lens.position.copy(eye);
        lens.up.set(-x*Math.sin(tilt),ct,-z*Math.sin(tilt));
        lens.lookAt(eye.clone().sub(dir));
        lens.aspect=w/height;
        // Keep the walk lens stable when looking overhead.
        let fov=clamp(82/Math.sqrt(lens.aspect),55,90);
        if(photo||inside&&photoScale){
          // Allow a wider lens on tall screens to keep both outside rails in frame.
          // Reserve a clear strip above the frame for the floating view buttons.
          const padY=Math.min(.45,112/height);
          fov=photoScale?clamp(360/Math.PI*Math.atan(Math.max(photoScale.xs*1.1/lens.aspect,photoScale.ys/(1-padY))),39,154):
            clamp(96/lens.aspect,63,88);
          const frame=photo&&!targets.length&&views[viewIndex]?.frame;
          if(frame?.half){
            const hfov=Math.min(.96,frame.half+.09);
            fov=Math.max(fov,Math.min(132,360/Math.PI*Math.atan(Math.tan(hfov)/lens.aspect)));
          }
        }
        lens.fov=clamp(360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/zoom),18,photo||photoScale?155:124);
        if(returnLens){
          const t=clamp((performance.now()-returnLens.start)/320,0,1);
          lens.fov=returnLens.fov+(lens.fov-returnLens.fov)*t*t*(3-2*t);
          if(t===1)returnLens=null;
        }
        if(lookTween)lens.fov=lookTween.from.fov+(lens.fov-lookTween.from.fov)*lookTween.t;
        lens.updateProjectionMatrix();renderView(lens,motion);return;
      }
      camera.position.copy(center).addScaledVector(dir,size*2);
      camera.up.set(-x*Math.sin(tilt),ct,-z*Math.sin(tilt));
      camera.lookAt(center);camera.updateMatrixWorld();
      const projected=new T.Box3().setFromPoints(bounds.map(v=>v.clone().applyMatrix4(camera.matrixWorldInverse)));
      const span=projected.getSize(new T.Vector3()),offset=projected.getCenter(new T.Vector3());
      const scale=Math.max((span.x+370)/w,(span.y+320)/height)*1.075/zoom;
      const cx=offset.x-panX*scale,cy=offset.y+panY*scale;
      camera.left=cx-w*scale/2;camera.right=cx+w*scale/2;
      camera.top=cy+height*scale/2;camera.bottom=cy-height*scale/2;
      camera.updateProjectionMatrix();
      renderView(camera,motion);
    }
    // Only sustained motion reduces the pixel budget. A single tap stays sharp.
    function request(){
      if(!raf)raf=requestAnimationFrame(now=>{
        raf=null;
        const moving=walker?.step(now,walk);
        if(trip){
          if(canWalk())stepTrip(now);
          else cancelTrip();
        }
        if(lookTween){
          const {from,turn,to,start}=lookTween;
          const u=clamp((now-start)/460,0,1),t=lookTween.t=u*u*(3-2*u);
          az=from.az+turn*t;tilt=from.tilt+(to-from.tilt)*t;zoom=from.zoom+(1-from.zoom)*t;
          if(u===1)lookTween=null;
        }
        const interacting=(touches.size||moving||trip||lookTween||wheelTimer)&&!api.compare&&!stopTour;
        const level=pace(interacting?now:null);
        if(level!==movingQuality){movingQuality=level;resize();}
        else drawFrame();
        if(moving||trip||lookTween||returnLens&&canWalk())request();
      });
    }
    function scale(factor){cancelTrip();lookTween=null;zoom=clamp(zoom*factor,inside?.72:.6,inside?4:6);request();}
    function preset(a,b,walk=false){
      cancelTrip();leaveFace();
      walker?.stop();lookTween=returnLens=null;photo=false;photoScale=null;inside=walk;el('orbitInside').setAttribute('aria-pressed',String(inside));
      az=a;tilt=b;panX=panY=0;zoom=1;request();}
    const click=(id,fn)=>bind(el(id),'click',()=>{fn();request();});
    click('orbitInside',()=>{
      if(inside){if(opts.ceiling&&hero)corner(firstView);else preset(start,.59);return;}
      if(views.length)enterRoom(Math.max(viewIndex,0));
      else preset(az,tilt,true);
    });
    const turn=angle=>{cancelTrip();leaveFace(true);lookTween=null;az+=angle;};
    click('orbitLeft',()=>turn(-TAU/8));click('orbitRight',()=>turn(TAU/8));
    click('orbitReset',()=>opts.ceiling&&hero?corner(firstView):preset(start,firstTilt));click('orbitTop',()=>preset(0,TAU/4));
    click('orbitBelow',()=>preset(start,-1.1));
    click('orbitIn',()=>scale(1.25));click('orbitOut',()=>scale(.8));
    for(const button of el('roomLayers').querySelectorAll('button')){
      const layer=layers[button.dataset.roomLayer];
      button.hidden=layer===layers.product?!design:!layer.children.length;
      layer.visible=true;
      button.setAttribute('aria-pressed','true');
      bind(button,'click',()=>{
        if(layer===layers.walls&&layer.visible)leaveFace(true);
        if(layer===layers.services&&layer.visible&&face?.point)faceWall(face.index);
        layer.visible=!layer.visible;
        button.setAttribute('aria-pressed',String(layer.visible));request();
      });
    }
    const isThinService=item=>pipeKinds.has(item?.kind)||item?.kind==='Sprinkler';
    let tap;
    bind(canvas,'pointerdown',e=>{
      if(touches.size===2)return;
      cancelTrip();
      tap=!touches.size&&e.button===0?e:null;canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);
    });
    const spread=()=>{const [a,b]=touches.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);};
    bind(canvas,'pointermove',e=>{
      const last=touches.get(e.pointerId);
      if(!last)return;
      if(tap&&Math.hypot(tap.clientX-e.clientX,tap.clientY-e.clientY)>6)tap=null;
      if(tap)return;
      const before=touches.size===2?spread():0,dx=e.clientX-last.clientX,dy=e.clientY-last.clientY;
      touches.set(e.pointerId,e);
      if(before||face||e.shiftKey||e.buttons===2){
        if(before>1)scale(spread()/before);
        if(!inside&&!photo){panX+=dx/(before?2:1);panY+=dy/(before?2:1);}
      }else{
        if(inside)manualLook();
        az-=dx*(inside?.005:.009);
        tilt=inside||photo?clamp(tilt+dy*(inside?.005:.007),-TAU/4,inside?1.38:.9):Math.sign(tilt)*clamp(Math.abs(tilt)+dy*Math.sign(tilt)*.007,.07,TAU/4);
      }
      request();
    });
    // A flush plate and the wall share a plane. A depth-sorted ray can hit
    // the plaster first, so pick by the plate's projected edges in elevation.
    function fittingAt(e,rect){
      const scale=rect.width/(camera.right-camera.left);
      let best,nearest=Infinity;
      const target=new T.Vector3();
      for(const side of sides){
        if(side.wall!==face.index)continue;
        for(const plate of side.marks){
          if(!plate.visible)continue;
          const f=plate.userData.fixture;
          plate.getWorldPosition(target).project(camera);
          const dx=Math.abs(e.clientX-rect.left-(1+target.x)*rect.width/2);
          const dy=Math.abs(e.clientY-rect.top-(1-target.y)*rect.height/2);
          const w=f.width*scale/2,h=f.height*scale/2;
          const gap=f.round?Math.hypot(dx,dy)-w:Math.max(dx-w,dy-h);
          if(gap<=(e.pointerType==='touch'?12:4)&&gap<nearest){nearest=gap;best=f;}
        }
      }
      return best;
    }
    bind(canvas,'pointerup',e=>{
      if(!tap||tap.pointerId!==e.pointerId||stopTour||api.present&&!canWalk())return;
      if(Math.hypot(tap.clientX-e.clientX,tap.clientY-e.clientY)>6){tap=null;return;}
      tap=null;
      const rect=canvas.getBoundingClientRect();
      // Floor is a real mesh, so a tap behind a closed door or pillar never
      // starts a trip. Check-site taps on objects retain their normal action.
      if(canWalk()||face){
        ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),inside?lens:camera);
        const hit=ray.intersectObjects(face?[layers.walls]:scene.children,true).find(({object})=>{
          for(let o=object;o;o=o.parent)if(!o.visible)return false;
          return object.material!==seeThrough&&object.material?.opacity!==0;
        });
        if(hit?.object===layers.floor){visit({x:hit.point.x,y:hit.point.z});return;}
        if(face){
          const fixture=fittingAt(e,rect);
          if(fixture)faceWall(face.index,fixture===face.point?null:fixture);
          else if(hit?.object?.userData.owner?.kind!=='Wall'&&hit?.object?.userData.owner)ui.choose(hit.object.userData.owner);
          else if(face.point)faceWall(face.index);
          return;
        }
        if(api.present)return;
      }
      const pick=(dx,dy)=>{
        const x=e.clientX-rect.left+dx,y=e.clientY-rect.top+dy;
        if(x<0||x>rect.width||y<0||y>rect.height)return;
        ray.setFromCamera(new T.Vector2(2*x/rect.width-1,1-2*y/rect.height),inside||photo?lens:camera);
        return ray.intersectObjects(scene.children,true).find(({object})=>{
          for(let o=object;o;o=o.parent)if(!o.visible)return false;
          return !!object.userData.owner&&object.material!==seeThrough;
        })?.object.userData.owner;
      };
      let owner=pick(0,0);
      // Give thin services a touch margin without changing the drawing or model.
      // If two items are close, preserve the exact wall hit.
      if(e.pointerType==='touch'&&owner?.kind==='Wall'&&model.items.some(isThinService)){
        const near=new Set();
        for(const [dx,dy] of [[0,6],[0,-6],[6,0],[-6,0]]){
          const item=pick(dx,dy);
          if(isThinService(item))near.add(item);
        }
        if(near.size===1)owner=near.values().next().value;
      }
      ui.choose(owner);
    });
    for(const name of ['pointercancel','pointerup','lostpointercapture'])bind(canvas,name,e=>{
      touches.delete(e.pointerId);
      if(!touches.size&&!trip){pace(null);if(movingQuality)request();}
    });
    bind(canvas,'contextmenu',e=>e.preventDefault());
    bind(canvas,'wheel',e=>{
      e.preventDefault();
      // Trackpads emit bursts of wheel events without a pointer release.
      // Reuse the drag budget and restore the full-size buffer once settled.
      clearTimeout(wheelTimer);
      wheelTimer=setTimeout(()=>{wheelTimer=null;request();},160);
      scale(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-150,150)*.003));
    });
    bind(canvas,'webglcontextlost',onLost);
    ui=controls(dialog,model,api,opts,bind);
    walker=walkInput(dialog,bind,canWalk,request);
    // The synchronous first paint includes the controls' initial changes.
    cancelAnimationFrame(raf);raf=null;
    observer=new ResizeObserver(()=>{
      if(canvas.clientWidth!==bufferWidth||canvas.clientHeight!==bufferHeight)resize();
    });
    observer.observe(el('roomStage'));resize();
    return dispose;
  }catch(err){dispose();throw err;}
}
