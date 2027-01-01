import {along,bottomHeight,featureName,footprint,formatLength,gapTypes,roomHeight} from './model.js';
import {wallWinding} from './openings.js';
import {bindPlane,planeGeometry,validatePlane,planeNames} from './plane-points.js';

export const purposes={sunroof:'Ceiling panels',kitchen:'Kitchen',both:'Both'};
export const kitchenMode=d=>['kitchen','both'].includes(d?.purpose)||!!d?.ept?.length;
export const pointTypes={
  switch:['Switch board','SW'],socket6:['6A socket','S6'],socket16:['16A socket','S16'],
  wire:['Electrical wire point','EL'],appliance:['Appliance point','AP'],
  water:['Water inlet','WI',true],drain:['Drainage outlet','DR',true],ro:['RO point','RO',true],
  plumbing:['Plumbing point','PL',true],gas:['Gas point','GA',true],chimney:['Chimney outlet','CH',true],
  other:['Other box','BX']
};
export const circular=type=>pointTypes[type]?.[2]===true;
export const pointCode=p=>(p.surface==='floor'?'F-':p.surface==='ceiling'?'C-':'')+pointTypes[p.type][1]+'-'+p.id;
export function nextPointId(points){
  const ids=new Set(points.map(p=>p.id));
  const next=Math.max(0,...ids)+1;
  if(next<=999999)return next;
  // A valid imported survey can already contain the highest allowed ID.
  let available=1;
  while(ids.has(available))available++;
  return available;
}
export const pointLocation=p=>p.surface?planeNames[p.surface]:'W'+(p.wall+1);
export const destinations=['Main entrance','Balcony','Utility area','Dining room','Washroom','Living room','Bedroom','Passage'];
const finite=n=>Number.isFinite(n)&&n>=0&&n<1e8;
const validName=s=>typeof s==='string'&&s.trim()&&s.length<=48&&!/[\x00-\x1f]/.test(s);
export function validateKitchen(d){
  if(d?.purpose!=null&&(typeof d.purpose!=='string'||!Object.hasOwn(purposes,d.purpose)))throw Error('Check survey type.');
  if(d?.ept==null)return;
  const pts=d.ept;
  if(!Array.isArray(pts)||pts.length>500||new Set(pts.map(p=>p?.id)).size!==pts.length)
    throw Error('Check the EPT point list.');
  const identities=new Set();
  for(const p of pts){
    if(p?.uid!=null){
      if(typeof p.uid!=='string'||!/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(p.uid)||identities.has(p.uid))throw Error('Check the EPT point list.');
      identities.add(p.uid);
    }
    if(!p||!Number.isSafeInteger(p.id)||p.id<1||p.id>999999||typeof p.type!=='string'||!Object.hasOwn(pointTypes,p.type)||
      !validName(p.label)||!finite(p.gap)||!finite(p.offset)||
      (circular(p.type)?!finite(p.diameter)||!p.diameter||p.width!=null||p.height!=null:
        !finite(p.width)||!p.width||!finite(p.height)||!p.height||p.diameter!=null))
      throw Error('Check the EPT point measurements.');
    if(p.surface!==undefined){validatePlane(p);continue;}
    if(!Number.isInteger(p.wall)||p.wall<0||p.wall>2000||
      !['left','right'].includes(p.side)||!['floor','top'].includes(p.vertical)||
      ![p.wallLength,p.wallHeight].every(finite)||!p.wallLength||!p.wallHeight||
      !Number.isFinite(p.angle)||![1,-1].includes(p.winding)||!['slab','ceiling','shed'].includes(p.ref))
      throw Error('Check the EPT point measurements.');
    pointBounds(p,p.wallLength,p.wallHeight);
  }
}
export function pointBounds(p,length,height){
  const width=circular(p.type)?p.diameter:p.width,h=circular(p.type)?p.diameter:p.height;
  if(!width||!h||![width,h,p.gap,p.offset].every(finite))throw Error('Enter all edge gaps and the size.');
  const across=length-p.gap-width,up=height-p.offset-h;
  if(across< -1e-6)throw Error('Side gap + width exceeds wall length by '+formatLength(-across)+'.');
  if(up< -1e-6)throw Error('Vertical gap + height exceeds wall height by '+formatLength(-up)+'.');
  return {left:p.side==='left'?p.gap:Math.max(0,across),bottom:p.vertical==='floor'?p.offset:Math.max(0,up),width,height:h};
}
// All coordinates are from the left when facing the wall from inside the room.
// A mirrored or rotated screen never changes these physical references.
export function wallFace(walls,index,objects,details){
  const w=walls[index],h=roomHeight(details);
  if(!w||w.rise||!h)return null;
  const winding=wallWinding(walls,objects.map(feature=>({feature})));
  const closed=Math.hypot(walls.at(-1).end.x-walls[0].start.x,walls.at(-1).end.y-walls[0].start.y)<1e-5;
  const near=i=>walls[i]?'W'+(i+1):closed?'W'+(i<0?walls.length:1):'End';
  const left=near(index-winding),right=near(index+winding);
  const shapes=[];
  const face={wall:index,wallLength:w.length,wallHeight:h.mm,ref:h.ref,angle:w.angle,winding};
  const add=(f,x,width,bottom,height,opening=false)=>{
    if(![x,width,bottom,height].every(Number.isFinite)||width<=0||height<=0)return;
    shapes.push({left:winding===1?x:w.length-x-width,bottom,width,height,opening,
      label:f.kind==='Door'&&f.destination?'Door → '+f.destination:featureName(f),kind:f.kind});
  };
  for(const f of objects){
    if(gapTypes.has(f.kind)){
      if(f.wall!==index)continue;
      const y=f.kind==='Window'?f.sill:f.kind==='WallCutout'?
        (details.slab!=null&&f.topDrop!=null?details.slab-f.topDrop-f.height:null):0;
      add(f,f.run,f.span,y,f.openSide?h.mm:f.height,true);
      continue;
    }
    if(!walls[f.wall]||f.route||f.pointOnly||f.kind==='WallFace')continue;
    let low,high;
    if(['Column','Partition','Wardrobe'].includes(f.kind)){low=0;high=f.height;}
    else{
      low=bottomHeight(f,details.slab,objects);
      high=['Beam','Girder','SunkenSlab'].includes(f.kind)?f.localSlab??details.slab:
        f.depth>0&&Number.isFinite(low)?low+f.depth:null;
    }
    if(!Number.isFinite(low)||!Number.isFinite(high))continue;
    const a=w.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const xs=footprint(walls[f.wall],f).flatMap(p=>{
      const dx=p.x-w.start.x,dy=p.y-w.start.y;
      return Math.abs(dx*s-dy*c)<.01?[dx*c+dy*s]:[];
    });
    if(xs.length>=2){
      const x=Math.max(0,Math.min(...xs)),end=Math.min(w.length,Math.max(...xs));
      if(end-x>.01)add(f,x,end-x,low,high-low);
    }
  }
  const manual=details.elevations?.find(v=>v.wall===index);
  return {...face,left,right,shapes,...manualOverlay(face,manual)};
}
// A manual view starts at the marked end of a wall. The inside elevation
// can run in the opposite direction. Raw-floor heights have no known offset.
export function manualOverlay(face,view){
  if(!view?.items?.length)return {};
  if(view.datum!=='finished'||Math.abs(view.length-face.wallLength)>.005||
     Math.abs(view.height-face.wallHeight)>.005)return {separateFront:true};
  const x=n=>face.winding===1?n:face.wallLength-n;
  return {fittings:view.items.map(item=>item.shape==='run'?
    {...item,left:x(item.left),width:x(item.width)}:
    {...item,left:Math.min(x(item.left),x(item.left+item.width))})};
}
export function bindPoint(p,face){
  const {wall,wallLength,wallHeight,winding,angle,ref}=face;
  const next={...p,wall,wallLength,wallHeight,winding,angle,ref};
  validateKitchen({ept:[next]});
  const box=pointBounds(next,wallLength,wallHeight);
  const x=box.left+box.width/2,y=box.bottom+box.height/2;
  for(const o of face.shapes.filter(o=>o.opening)){
    const dx=Math.max(o.left-x,x-o.left-o.width,0),dy=Math.max(o.bottom-y,y-o.bottom-o.height,0);
    if(circular(p.type)?Math.hypot(dx,dy)<box.width/2-1e-6:dx<box.width/2-1e-6&&dy<box.height/2-1e-6)
      throw Error('Point overlaps '+o.label+'. Check the edge gaps.');
  }
  return next;
}
export function pointIssue(p,face){
  if(!face)return 'Select a straight wall with a room height.';
  try{bindPoint(p,face);}catch(e){return e.message;}
  if(p.winding!==face.winding||p.angle!==face.angle||Math.abs(p.wallLength-face.wallLength)>.001||
     p.ref!==face.ref||p.vertical==='top'&&Math.abs(p.wallHeight-face.wallHeight)>.001)
    return 'Wall changed. Check the edge gaps and save again.';
}
export function newPlanePoint(p,walls,d){
  const next=bindPlane(p,walls,d);
  validateKitchen({ept:[next]});
  const {center}=planeGeometry(next,walls,d);
  for(const other of planeEntries(walls,d,next.surface)){
    if(other.issue||other.point.id===p.id)continue;
    if(Math.hypot(other.center.x-center.x,other.center.y-center.y)<.001)
      throw Error('This point already exists. Change the position.');
  }
  return next;
}
export function planeEntries(walls,d,surface){
  return (d.ept||[]).filter(p=>p.surface&&(!surface||surface===p.surface)).map(point=>{
    try{return {point,...planeGeometry(point,walls,d)};}
    catch(e){return {point,issue:e.message};}
  });
}
export function kitchenChecks(walls,objects,d){
  if(!kitchenMode(d))return [];
  const checks=[],faces=new Map();
  for(const {point:p,issue} of planeEntries(walls,d)){
    if(issue)checks.push({target:'ept',point:p.id,blocking:true,text:pointCode(p)+' · '+pointLocation(p)+' · '+issue});
  }
  for(const p of d.ept||[]){
    if(p.surface)continue;
    if(!faces.has(p.wall))faces.set(p.wall,wallFace(walls,p.wall,objects,d));
    const issue=pointIssue(p,faces.get(p.wall));
    if(issue)checks.push({target:'ept',point:p.id,wall:p.wall,blocking:true,text:pointCode(p)+' · W'+(p.wall+1)+' · '+issue});
  }
  const doors=objects.filter(o=>o.kind==='Door');
  const name=f=>f.destination?.trim().toLowerCase().replace(/\s+/g,' ');
  if(doors.length>1)for(const f of doors){
    if(!name(f)||doors.some(o=>o!==f&&name(o)===name(f)))
      checks.push({target:'destination',index:objects.indexOf(f),wall:f.wall,blocking:true,
        text:'W'+(f.wall+1)+' · Give each door a different destination.'});
  }
  return checks;
}
export function pointPosition(p,face,w){
  const b=pointBounds(p,w.length,face.wallHeight);
  const run=b.left+b.width/2;
  return along(w,face.winding===1?run:w.length-run);
}
export function kitchenViews(walls,objects,d){
  if(!kitchenMode(d))return [];
  const ids=new Set((d.ept||[]).filter(p=>!p.surface).map(p=>p.wall));
  for(const o of objects)if(o.kind==='Door'&&o.destination)ids.add(o.wall);
  return [...ids].sort((a,b)=>a-b).map(i=>{
    const face=wallFace(walls,i,objects,d);
    return face&&{...face,points:(d.ept||[]).filter(p=>p.wall===i)};
  }).filter(Boolean);
}
export function pointSummary(p,fmt=formatLength){
  if(p.surface)return [pointCode(p),p.label,'W'+(p.first+1)+' '+fmt(p.gap),'W'+(p.second+1)+' '+fmt(p.offset),
    circular(p.type)?'Ø '+fmt(p.diameter):fmt(p.width)+' × '+fmt(p.height)].join(' · ');
  return [pointCode(p),p.label,p.side+' '+fmt(p.gap),p.vertical+' '+fmt(p.offset),
    circular(p.type)?'Ø '+fmt(p.diameter):fmt(p.width)+' × '+fmt(p.height)].join(' · ');
}
// Keep CAD axes aligned with the inside view. Convert Y only in the DXF writer.
// A standalone elevation has its floor and left corner at CAD (0, 0).
export function appendKitchenFronts(scene,walls,objects,d,selection='all'){
  const single=Number.isInteger(selection);
  const views=kitchenViews(walls,objects,d).filter(f=>!single||f.wall===selection);
  if(single&&!views.length)throw Error('Wall elevation changed. Open Finish survey again.');
  if(!views.length)return;
  let right=0;
  for(const path of scene.paths)for(const p of [...path.points,...path.extrema||[]])right=Math.max(right,p.x);
  // Leave space for the measurement register of a separately measured front.
  for(const n of scene.notes)if(n.manualFront)right=Math.max(right,n.p.x+45*n.text.length);
  const x=single?0:right+2200;
  let y=single?-views[0].wallHeight:Math.min(0,...walls.map(w=>w.start.y));
  const note=(a,b,text)=>scene.notes.push({p:{x:a,y:b},text});
  const rect=(x,y,width,height)=>scene.paths.push({closed:true,layer:'Elevation',
    points:[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}]});
  const dims=scene.eptDimensions??=[];
  const dim=(x1,y1,x2,y2,nx,ny,gap,prefix='')=>{
    // Flush gaps are real readings. Keep them in the register, since a
    // zero-length CAD dimension has no direction.
    if(Math.hypot(x2-x1,y2-y1)<1e-6)return;
    dims.push({a:{x:x1,y:y1},b:{x:x2,y:y2},normal:{x:nx,y:ny},gap,prefix});
  };
  for(const face of views){
    const {wall,wallLength:l,wallHeight:h}=face;
    if(selection!=='plan'){
      const top=face.ref==='ceiling'?'FALSE CEILING':face.ref==='shed'?'TIN SHED':'SLAB';
      note(x,y-200,'W'+(wall+1)+' / EPT / INSIDE / LEFT '+face.left+' - RIGHT '+face.right+' / '+formatLength(l)+' x '+formatLength(h)+' / '+top+(face.ref==='shed'?'':' / B.O.C.'));
      rect(x,y,l,h);
      dim(x,y+h,x+l,y+h,0,1,185);
      dim(x,y,x,y+h,-1,0,185);
    }
    let row=0;
    if(selection!=='plan')for(const s of face.shapes){
      const a=x+s.left,b=y+h-s.bottom-s.height;
      rect(a,b,s.width,s.height);
      const label=s.label.replace('→','to');
      note(a,b+55,label);
      const extra=s.kind==='Door'?' / lintel '+formatLength(s.bottom+s.height):'';
      note(x+l+360,y+row++*105,label+' / left '+formatLength(s.left)+' / '+(s.kind==='Window'?'sill ':'floor ')+formatLength(s.bottom)+' / '+formatLength(s.width)+' x '+formatLength(s.height)+extra);
    }
    for(const p of face.points){
      const issue=pointIssue(p,face);
      if(!issue&&!single)scene.notes.push({p:pointPosition(p,face,walls[wall]),text:pointCode(p),eptTag:true});
      if(selection==='plan')continue;
      note(x+l+360,y+row++*105,(issue?'CHECK / ':'')+pointSummary(p).replaceAll(' · ',' / ').replace('Ø','DIA').replace('×','x'));
      if(issue)continue;
      const box=pointBounds(p,l,h),a=x+box.left,b=y+h-box.bottom-box.height;
      const right=a+box.width,bottom=b+box.height,cx=a+box.width/2,cy=b+box.height/2;
      const left=p.side==='left',floor=p.vertical==='floor';
      dim(left?x:x+l,cy,left?a:right,cy,0,floor?-1:1,0);
      dim(cx,floor?y+h:y,cx,floor?bottom:b,left?1:-1,0,0);
      if(circular(p.type)){
        const center={x:cx,y:cy};
        scene.paths.push({layer:'Elevation',points:[center],center,radius:p.diameter/2});
        dim(a,cy,right,cy,0,floor?-1:1,box.height/2+95,'DIA ');
      }else{
        rect(a,b,box.width,box.height);
        const edge=floor?b:bottom,side=left?right:a;
        dim(a,edge,right,edge,0,floor?-1:1,95);
        dim(side,b,side,bottom,left?1:-1,0,95);
      }
      scene.notes.push({p:{x:cx,y:cy},text:pointCode(p),eptTag:true});
    }
    y+=Math.max(h,row*105)+1100;
  }
}

// Both planes use the same XY as the survey, including ceiling points.
// Keep the two sets on independent CAD layers even in the combined plan.
export function appendPlanePoints(scene,d,surface){
  const entries=planeEntries(scene.walls,d,surface);
  if(!entries.length){
    if(surface)throw Error('Surface points changed. Open Finish survey again.');
    return;
  }
  if(surface)scene.elevationTitle=planeNames[surface].toUpperCase()+' EPT PLAN';
  const dims=scene.eptDimensions??=[];
  let left=0,y=0;
  for(const path of scene.paths)for(const q of [...path.points,...path.extrema||[]]){
    left=Math.min(left,q.x);y=Math.max(y,q.y);
  }
  for(const n of scene.notes)y=Math.max(y,n.p.y);
  y+=1000;
  const line=text=>{scene.notes.push({p:{x:left,y},text});y+=102;};
  const dim=(a,b,normal,gap,prefix='')=>{
    if(Math.hypot(b.x-a.x,b.y-a.y)>1e-6)dims.push({a,b,normal,gap,prefix});
  };
  line('EPT / PLAN VIEW / WALL TO NEAREST EDGE / BOX WIDTH ALONG FIRST WALL');
  for(const {point:p,issue,shape,center,readings,u,v,round,width} of entries){
    line((issue?'CHECK / ':'')+pointLocation(p)+' / '+pointSummary(p).replaceAll(' · ',' / ').replace('Ø','DIA').replace('×','x'));
    if(issue)continue;
    scene.paths.push({...shape,layer:'EPT_'+pointLocation(p)});
    scene.notes.push({p:center,text:pointCode(p),eptTag:true});
    for(const {start,end,axis} of readings)dim(start,end,{x:-axis.y,y:axis.x},0);
    if(round){
      const edge=sign=>({x:center.x+sign*u.x*width/2,y:center.y+sign*u.y*width/2});
      dim(edge(-1),edge(1),v,width/2+95,'DIA ');
    }else{
      const [,b,c,e]=shape.points;
      dim(e,c,v,95);dim(b,c,u,95);
    }
  }
}

// Without a known size the opposite edge cannot be inferred yet.
export function oppositeGap(span,gap,size){
  if(!finite(gap)||!finite(size)||!size||gap+size>span+1e-6)return null;
  return Math.max(0,span-gap-size);
}

export function wallFixtures(walls,objects,details){
  if(!details?.ept?.length)return [];
  const flat=planeEntries(walls,details).filter(f=>!f.issue).map(({point:p,center,u,width,depth,round})=>({
    surface:p.surface,center,u,width,height:depth,round,type:p.type,code:pointCode(p)
  }));
  return flat.concat(kitchenViews(walls,objects,details).flatMap(face=>face.points.filter(p=>!pointIssue(p,face)).map(p=>{
    const b=pointBounds(p,face.wallLength,face.wallHeight);
    const center=b.left+b.width/2;
    return {...b,wall:p.wall,run:face.winding===1?center:face.wallLength-center,
      round:circular(p.type),type:p.type,code:pointCode(p)};
  })));
}
