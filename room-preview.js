// Read-only orthographic cutaway. Coordinates never go back to the survey.
import {along,bottomHeight,pipeHeightIssue,gapTypes,pipeKinds,routePoint,routeLength,serviceDiameter} from './model.js';
import {segmentPoints,shape} from './footprints.js';
export {segmentPoints};
import {wallWinding} from './openings.js';

// Route stations live in their owning wall's axes. Manual pipe footprints
// have already been transformed to the drawing by geometry().
export function pipeAxis(wall,path){
  const {route:r}=path.feature,pts=path.points;
  if(!r){
    if(pts.length!==4)return [];
    const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    return [mid(pts[0],pts[3]),mid(pts[1],pts[2])];
  }
  const count=r.turn?20:1,length=routeLength(r);
  return Array.from({length:count+1},(_,i)=>{
    const point=routePoint(r,length*i/count);
    return along(wall,point.x,point.y);
  });
}
export function roomMesh(scene,objects,h,columnParts){
  const walls=scene.walls,faces=[],floor=[],omitted=new Set(),winding=wallWinding(walls);
  const point=(p,z)=>[p.x,p.y,z];
  function panel(a,b,lo,hi,color,wall=false){
    if(hi<=lo||Math.hypot(b.x-a.x,b.y-a.y)<.001)return;
    faces.push({pts:[point(a,lo),point(b,lo),point(b,hi),point(a,hi)],color,wall});
  }
  for(const w of walls){
    const pts=segmentPoints(w);
    floor.push(...pts.slice(0,-1).map(p=>point(p,0)));
    const color=Math.abs(w.end.y-w.start.y)>Math.abs(w.end.x-w.start.x)?'#d6d5c9':'#f2ede2';
    if(w.rise){
      for(let i=1;i<pts.length;i++)panel(pts[i-1],pts[i],0,h,color,true);
      continue;
    }
    const startFace=faces.length;
    let cursor=w.start;
    for(const f of objects.filter(f=>gapTypes.has(f.kind)&&f.wall===w.index).sort((a,b)=>a.run-b.run)){
      const a=along(w,f.run),b=along(w,f.run+f.span);
      panel(cursor,a,0,h,color,true);cursor=b;
      if(f.openSide)continue;
      const top=f.kind==='WallCutout'?h-f.topDrop:null;
      const lo=f.kind==='Window'?f.sill:f.kind==='WallCutout'?top-f.height:0;
      const hi=top??lo+f.height;
      if(!Number.isFinite(lo)||!(f.height>0)||lo<0||hi>h||!(hi>lo)||f.kind==='WallCutout'&&f.topDrop==null){
        omitted.add(f);panel(a,b,0,h,'#d5b685',true);continue;
      }
      panel(a,b,0,lo,color,true);panel(a,b,hi,h,color,true);
      if(f.kind==='Window'){
        panel(a,b,lo,hi,'#9fcdd4',true);
        const mid=along(w,f.run+f.span/2);
        panel(a,mid,lo,hi,'#bddfe4',true);
      }
    }
    panel(cursor,w.end,0,h,color,true);
    // Paint markings with their host panels so depth sorting cannot put the
    // wall in front of one edge of a fitting. Never draw on a cut-away wall.
    const fittings=(scene.fixtures||[]).filter(f=>f.wall===w.index);
    if(fittings.length&&faces.length>startFace){
      const panels=faces.slice(startFace);
      const marks=fittings.map(f=>{
        const outline=f.round?Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]):
          [[-1,-1],[1,-1],[1,1],[-1,1]];
        return {color:f.round?'#235f79':'#bb681e',pts:outline.map(([x,y])=>
          point(along(w,f.run+x*f.width/2),f.bottom+(1+y)*f.height/2))};
      });
      const group={panels:panels.map(({pts,color})=>({pts,color})),marks};
      for(const panel of panels)panel.markGroup=group;
    }
  }
  const beams=[];
  if(columnParts)for(const p of scene.paths){
    const f=p.feature;
    if(!['Beam','Girder'].includes(f?.kind)||p.bulges?.some(Boolean)||p.headIndex!=null)continue;
    const lo=bottomHeight(f,scene.slab,objects),hi=f.localSlab??f.upperLevel??h;
    if(lo>0&&hi>lo&&hi<=h)beams.push({...shape(p.points),lo,hi});
  }
  for(const p of scene.paths){
    const f=p.feature;
    if(!f||gapTypes.has(f.kind))continue;
    if(p.headIndex!=null||p.outletIndex!=null){omitted.add(f);continue;}
    if(pipeKinds.has(f.kind)){
      const bottom=bottomHeight(f,scene.slab,objects);
      // The two end faces of a measured straight run define the cylinder.
      // No inferred height or invented fittings for an unmeasured bend.
      const pts=p.points,diam=serviceDiameter(f);
      if(pipeHeightIssue(f,scene.slab,objects)||!(diam>0)||bottom+diam>h||
        pts.length!==4||p.bulges?.some(Boolean)||f.mitres?.some(Boolean)||
        [0,1].some(i=>Math.abs(Math.hypot(pts[i].x-pts[3-i].x,pts[i].y-pts[3-i].y)-diam)>.01)){
        omitted.add(f);continue;
      }
      const ring=(a,b)=>Array.from({length:16},(_,i)=>{
        const t=i*Math.PI/8,k=(1+Math.cos(t))/2;
        return [a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,bottom+diam*(1+Math.sin(t))/2];
      });
      const a=ring(pts[0],pts[3]),b=ring(pts[1],pts[2]);
      const shades=f.kind==='FirePipe'?['#bd5149','#d56861','#f29280']:['#286e76','#408b93','#73b5b6'];
      faces.push({pts:a,color:shades[0]},{pts:b,color:shades[0]});
      a.forEach((v,i)=>{
        const j=(i+1)%a.length;
        faces.push({pts:[v,a[j],b[j],b[i]],color:shades[Math.round(1+Math.sin((i+.5)*Math.PI/8))],smooth:true});
      });
      continue;
    }
    let lo=0,hi=h,color='#707b77';
    if(['Beam','Girder','SunkenSlab'].includes(f.kind)){
      lo=bottomHeight(f,scene.slab,objects);hi=f.localSlab??f.upperLevel??h;
      color=f.kind==='SunkenSlab'?'#b0a694':'#72ac90';
    }else if(['Column','Partition'].includes(f.kind))hi=f.height??(f.roomLevel==='full'?h:null);
    else{omitted.add(f);continue;}
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi<=lo||hi>h||p.bulges?.some(Boolean)){
      omitted.add(f);continue;
    }
    const poly=p.radius?Array.from({length:24},(_,i)=>({x:p.center.x+p.radius*Math.cos(i*Math.PI/12),y:p.center.y+p.radius*Math.sin(i*Math.PI/12)})):p.points;
    const parts=f.kind==='Column'&&beams.length?columnParts({...shape(poly),lo,hi},beams):null;
    for(const part of parts??[{points:poly,lo,hi}]){
      const pts=part.points;
      for(let j=0;j<pts.length;j++)panel(pts[j],pts[(j+1)%pts.length],part.lo,part.hi,color);
      if(part.hi===hi)faces.push({pts:pts.map(v=>point(v,hi)),color:f.kind==='Column'?'#424944':'#b2ccbf'});
    }
  }
  const planeMarks=(scene.fixtures||[]).filter(f=>f.surface).map(f=>{
    const outline=f.round?Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]):
      [[-1,-1],[1,-1],[1,1],[-1,1]];
    const {u,center:c}=f;
    return {surface:f.surface,color:f.round?'#235f79':'#bb681e',pts:outline.map(([x,y])=>[
      c.x+u.x*f.width*x/2-u.y*f.height*y/2,c.y+u.y*f.width*x/2+u.x*f.height*y/2,f.surface==='floor'?0:h])};
  });
  return {faces,floor,planeMarks,winding,omitted:omitted.size,h};
}
// Kitchen Designer renderer3d.js tests the camera against each outward
// wall normal. For an orthographic lens the direction is constant across
// the room. Keep coordinates in mm and use the same winding as the survey.
export function renderPreview(svg,mesh,angle,tilt=.57,zoom=1){
  const c=Math.cos(angle),s=Math.sin(angle),up=Math.sin(tilt),forward=Math.cos(tilt);
  const project=([x,y,z])=>[x*c-y*s,(x*s+y*c)*up-z*forward,(x*s+y*c)*forward+z*up];
  const floor=mesh.floor.map(project),bounds=floor.concat(mesh.floor.map(([x,y])=>project([x,y,mesh.h])));
  const range=k=>[Math.min(...bounds.map(v=>v[k])),Math.max(...bounds.map(v=>v[k]))];
  const [x,X]=range(0),[y,Y]=range(1),pad=Math.max(X-x,Y-y)*.07;
  const w=(X-x+2*pad)/zoom,h=(Y-y+2*pad)/zoom;
  svg.setAttribute('viewBox',[(x+X-w)/2,(y+Y-h)/2,w,h].join(' '));
  const polygon=(pts,color,opacity=1,smooth=false)=>'<polygon fill="'+color+'" opacity="'+opacity+'" points="'+pts.map(([x,y])=>x+','+y).join(' ')+'" '+(smooth?'stroke="'+color+'" ':'')+'vector-effect="non-scaling-stroke"/>';
  const faces=mesh.faces.map(({pts,color,wall,smooth,markGroup})=>{
    const points=pts.map(project);
    const front=wall&&((pts[1][1]-pts[0][1])*s-(pts[1][0]-pts[0][0])*c)*mesh.winding>0;
    return {points,color,front,smooth,markGroup,depth:points.reduce((d,p)=>d+p[2],0)/points.length};
  }).sort((a,b)=>a.depth-b.depth);
  const drawn=new Set();
  const base=tilt<0?mesh.floor.map(([x,y])=>project([x,y,mesh.h])):floor;
  const marks=(mesh.planeMarks||[]).filter(f=>f.surface===(tilt<0?'ceiling':'floor'));
  svg.innerHTML=polygon(base,'#e2e5db')+marks.map(f=>polygon(f.pts.map(project),f.color)).join('')+faces.map(f=>{
    const {markGroup:group}=f;
    if(!group||f.front)return polygon(f.points,f.color,f.front?.08:1,f.smooth);
    if(drawn.has(group))return '';
    drawn.add(group);
    return [...group.panels,...group.marks].map(v=>polygon(v.pts.map(project),v.color)).join('');
  }).join('');
}

// Redraw only when the user moves the camera. No permanent animation loop.
export function orbitPreview(dialog,mesh,front,surface){
  const svg=dialog.querySelector('#orbitRoom'),touches=new Map(),events=new AbortController();
  const bind=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal,passive:false});
  const initialAngle=front?Math.atan2((front.start.y-front.end.y)*mesh.winding,(front.end.x-front.start.x)*mesh.winding):-.54;
  const initialTilt=front ? .18:surface==='ceiling'?-1.18:surface==='floor'?1.24:.57;
  let angle=initialAngle,tilt=initialTilt,zoom=1,frame;
  function paint(){
    cancelAnimationFrame(frame);frame=null;
    renderPreview(svg,mesh,angle,tilt,zoom);
  }
  function draw(){if(!frame)frame=requestAnimationFrame(paint);}
  function scale(factor){zoom=Math.min(4,Math.max(.65,zoom*factor));draw();}
  const distance=()=>{const [a,b]=touches.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);};
  bind(svg,'pointerdown',e=>{
    if(e.button!==0||touches.size>=2)return;
    svg.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);
  });
  bind(svg,'pointermove',e=>{
    const last=touches.get(e.pointerId);
    if(!last)return;
    const before=touches.size===2?distance():0;
    touches.set(e.pointerId,e);
    if(touches.size===2){if(before>1)scale(distance()/before);return;}
    angle+=(e.clientX-last.clientX)*.012;
    tilt=Math.sign(tilt)*Math.max(.08,Math.min(Math.PI/2,Math.abs(tilt)+(e.clientY-last.clientY)*.007*Math.sign(tilt)));
    draw();
  });
  for(const name of ['pointercancel','pointerup','lostpointercapture'])bind(svg,name,e=>touches.delete(e.pointerId));
  bind(svg,'wheel',e=>{
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?svg.clientHeight:1);
    scale(Math.exp(-Math.max(-160,Math.min(160,delta))*.004));
  });
  const click=(id,fn)=>bind(dialog.querySelector('#'+id),'click',()=>{fn();paint();});
  click('orbitLeft',()=>angle-=Math.PI/4);
  click('orbitRight',()=>angle+=Math.PI/4);
  click('orbitTop',()=>{angle=0;tilt=Math.PI/2;zoom=1;});
  if(mesh.planeMarks.some(f=>f.surface==='ceiling'))click('orbitBelow',()=>{angle=0;tilt=-Math.PI/2;zoom=1;});
  click('orbitReset',()=>{angle=initialAngle;tilt=initialTilt;zoom=1;});
  click('orbitIn',()=>scale(1.35));
  click('orbitOut',()=>scale(1/1.35));
  dialog.onclose=()=>{events.abort();cancelAnimationFrame(frame);svg.replaceChildren();dialog.onclose=null;};
  paint();
}

// A single live renderer. Closing while the module is loading must not
// install controls in a later room or leave a WebGL context behind.
let dispose, revision=0;
// Fetch samples alongside the renderer, without allocating a WebGL context.
export function preparePreviewRoom(objects){
  return Promise.all([import('./room-scene.js'),import('./room-joints.js'),
    import('./room-samples.js').then(m=>m.prepareFinishes(objects))]);
}
export async function startPreview(dialog,scene,objects,h,design,options={}){
  dispose?.();
  const ticket=++revision;
  const el=id=>dialog.querySelector('#'+id);
  const current=()=>ticket===revision&&dialog.open;
  const show=(id,yes)=>{el(id).toggleAttribute('hidden',!yes);};
  for(const id of ['roomLayers','roomCanvas','orbitInside','orbitBelow','orbitRoom','roomOmitted','roomFinish','roomLevelHint','roomDepthHint','roomFallback'])show(id,false);
  show('roomLoading',true);
  dialog.onclose=()=>{if(!dialog.open){revision++;dispose?.();dispose=null;}};
  let columnParts;
  const fallback=()=>{
    if(!current())return;
    dispose?.();dispose=null;
    for(const id of ['roomLayers','roomCanvas','orbitInside','orbitBelow','roomLoading','roomFinish','roomLevelHint','roomDepthHint'])show(id,false);
    const mesh=roomMesh(scene,objects,h,columnParts);
    show('roomFallback',true);show('orbitRoom',true);show('roomOmitted',!!mesh.omitted);
    show('orbitBelow',mesh.planeMarks.some(f=>f.surface==='ceiling'));
    orbitPreview(dialog,mesh,scene.walls[options.eptWall],options.eptWall);
    dispose=dialog.onclose;
  };
  try{
    const [{mountRoom},joints]=await preparePreviewRoom(objects);
    columnParts=joints.columnParts;
    if(!current())return;
    // A disposed WebGL canvas cannot be reused immediately on iOS.
    const canvas=el('roomCanvas').cloneNode(false);
    el('roomCanvas').replaceWith(canvas);
    if(!canvas.getContext('webgl2',{alpha:true,antialias:true}))return fallback();
    show('orbitInside',true);show('roomCanvas',true);show('roomLayers',true);show('orbitBelow',true);show('roomFinish',true);
    show('roomLoading',false);
    dispose=mountRoom(dialog,scene,objects,h,design,fallback,options);
  }catch(err){console.warn('Using basic 3D preview',err);fallback();}
}
