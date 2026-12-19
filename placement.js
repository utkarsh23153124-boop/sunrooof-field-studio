// The search works in a wall-aligned frame. Every proposed assembly is then
// checked against the actual survey, including curves and re-entrant corners.
import {arcExtrema,boundaryFit,containsPoint,edgeGap,loopEdges} from './curves.js';
import {wallsFor,distance,gapTypes,obstacleClearances,resolvedDuct,bottomHeight,featureName,checkStraightBoundary} from './model.js';
import {ductClearance,ductHeightConflict} from './guides.js';

const eps=1e-6;
const corners=({x,y,w,h})=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const limits=points=>{
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};
};
const boxGap=(a,b)=>Math.max(b.x-a.x-a.w,a.x-b.x-b.w,b.y-a.y-a.h,a.y-b.y-b.h);
function transformEdge(e,move){
  return {...e,start:move(e.start),end:move(e.end)};
}
export function measuredFrame(steps,objects,details,reference){
  const walls=wallsFor(steps);
  if((details.scope??'room')!=='room'||walls.length<2||distance(walls.at(-1).end,walls[0].start)>eps)
    throw Error('Close the whole room before placing Sunrooof.');
  checkStraightBoundary(walls);
  const ref=reference==null?(walls.find(w=>!w.rise)??walls[0]):walls[reference];
  if(!ref)throw Error('Select the top reference wall again.');
  // Face the same direction as the approved top edge even when the survey
  // was drawn counterclockwise. Never mirror a product or its finish.
  const area=walls.reduce((sum,w)=>sum+w.start.x*w.end.y-w.end.x*w.start.y,0);
  const reversed=reference!=null&&area<0;
  const angle=reference==null?(ref.angle%90===0?0:ref.angle):ref.angle+(reversed?180:0);
  const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180);
  const rotate=p=>({x:p.x*c+p.y*s,y:p.y*c-p.x*s});
  const rotated=walls.map(w=>transformEdge(w,rotate));
  const bounds=limits(rotated.flatMap(w=>[w.start,...arcExtrema(w)]));
  const local=p=>{const q=rotate(p);return {x:q.x-bounds.x,y:q.y-bounds.y};};
  const world=p=>({x:(p.x+bounds.x)*c-(p.y+bounds.y)*s,y:(p.x+bounds.x)*s+(p.y+bounds.y)*c});
  const edges=walls.map(w=>transformEdge(w,local)),obstacles=[],zones=[];
  const room={L:bounds.w,W:bounds.h};
  if(![room.L,room.W].every(n=>Number.isFinite(n)&&n>0&&n<=50000))throw Error('Check the measured dimensions. Preview supports up to 50 m per side.');
  for(const f of objects){
    if(gapTypes.has(f.kind))continue;
    if(f.kind==='WallFace'||f.pointOnly)throw Error('Resolve separate wall faces and fixture diameters before planning.');
    const {profile}=obstacleClearances(walls,objects,f);
    const outline=(profile.edges??loopEdges(profile.points)).map(e=>transformEdge(e,local));
    const center=profile.center&&local(profile.center),r=profile.radius;
    const box=center?{x:center.x-r,y:center.y-r,w:2*r,h:2*r}:limits(outline.flatMap(e=>[e.start,...arcExtrema(e)]));
    const shape={...box,kind:f.kind,name:featureName(f),edges:outline,...(center?{shape:'circle',center,radius:r}:{})};
    const bottom=bottomHeight(f,details.slab,objects);
    if(f.kind==='Ceiling'&&f.ceilingRole!=='exclude'){
      const full=!center&&outline.length===edges.length&&edges.every(e=>outline.some(o=>
        (distance(e.start,o.start)<eps&&distance(e.end,o.end)<eps&&Math.abs((e.rise||0)-(o.rise||0))<eps)||
        (distance(e.start,o.end)<eps&&distance(e.end,o.start)<eps&&Math.abs((e.rise||0)+(o.rise||0))<eps)));
      if(full||f.ceilingRole==='level'){
        zones.push({...shape,bottom,confirmed:f.ceilingRole==='level'});continue;
      }
    }
    obstacles.push(shape);
  }
  const ducts=objects.filter(f=>f.kind==='Duct');
  if(ducts.some(f=>ductHeightConflict(resolvedDuct(f,details.slab,objects),details.slab)))
    throw Error('Correct the AC duct height before preview.');
  const bottoms=ducts.map(f=>bottomHeight(f,details.slab,objects));
  const top=bottoms.length&&!ducts.some(f=>f.approximate)&&bottoms.every(Number.isFinite)?Math.min(...bottoms)-ductClearance:null;
  if(top!=null&&top<=0)throw Error('Correct the AC duct height before preview.');
  const rectangle=edges.length===4&&edges.every(e=>!e.rise&&
    (Math.abs(e.start.x-e.end.x)<eps||Math.abs(e.start.y-e.end.y)<eps));
  return {room,obstacles,zones,top,edges,world,angle,rectangle,anchor:local(reversed?ref.end:ref.start),reference:ref.index};
}
function intersects(u,shape,gap=0){
  if(boxGap(u,shape)>=gap+eps)return false;
  if(shape.center){
    const p=shape.center;
    return Math.hypot(p.x-Math.max(u.x,Math.min(p.x,u.x+u.w)),p.y-Math.max(u.y,Math.min(p.y,u.y+u.h)))<shape.radius+gap-eps;
  }
  // The existing planner reserves the configured gap along both axes.
  const expanded=loopEdges(corners({x:u.x-gap+eps,y:u.y-gap+eps,w:u.w+2*gap-2*eps,h:u.h+2*gap-2*eps}));
  if(boxGap(u,shape)>=gap-eps)return false;
  if(containsPoint(shape.edges,expanded[0].start)||containsPoint(expanded,shape.edges[0].start))return true;
  return expanded.some(a=>shape.edges.some(b=>edgeGap(a,b)<eps));
}
export function placementIssues(frame,units,params){
  const issues=[];
  for(const [index,u] of units.entries()){
    const name=u.code+' #'+(index+1);
    const fit=boundaryFit(frame.edges,{points:corners(u)});
    if(fit.outside||fit.mm+eps<params.wallGap)issues.push(name+' · '+(fit.outside?'outside the room':'too close to W'+(fit.wall+1)+' ('+Number(fit.mm.toFixed(2))+' mm)'));
    for(const o of frame.obstacles){
      const gap=o.kind==='Wardrobe'?params.wardrobeGap:params.obstacleGap;
      if(intersects(u,o,gap))issues.push(name+' · check '+o.name+' clearance ('+gap+' mm required)');
    }
    for(const v of units.slice(0,index))if(boxGap(u,v)<params.portionGap-eps)
      issues.push(name+' · too close to '+v.code);
  }
  return issues;
}
export function zoneChecks(frame,units){
  const notes=[];
  for(const zone of frame.zones){
    if(!units.some(u=>intersects(u,zone)))continue;
    if(!zone.confirmed)notes.push('Confirm the full false ceiling as a height reference or keep-out in Object measurements.');
    if(zone.bottom==null)notes.push('Measure the underside of '+zone.name+'.');
    else if(frame.top!=null&&frame.top>zone.bottom+eps)notes.push('Duct-based top is above '+zone.name+'. Review the available height.');
  }
  return [...new Set(notes)];
}
export function findOptions(frame,catalog,rules,engine){
  const {room,obstacles}=frame,params=engine.params(rules);
  const search=engine.plan({room,obstacles,catalog,rules});
  const options=[];
  for(const design of catalog.designs){
    const ranked=search.options.find(o=>o.designCode===design.code);
    const valid=u=>!placementIssues(frame,u,params).length;
    const chosen=ranked&&[ranked,...ranked.alternatives].find(o=>valid(o.units));
    if(chosen){options.push(chosen);continue;}
    // An irregular wall or an L-shaped service can defeat a box search.
    // Try real catalogue sizes at a bounded set of extra locations.
    if(frame.rectangle&&!obstacles.some(o=>o.edges.length!==4||o.edges.some(e=>e.rise||Math.abs(e.start.x-e.end.x)>eps&&Math.abs(e.start.y-e.end.y)>eps)))continue;
    const sizes=design.sizes.flatMap(size=>[false,true].map(rotated=>{
      const def=engine.outerOf(size,design.colours[0].code);
      return {code:size.code,rotated,w:rotated?def.rowsSide:def.colsSide,h:rotated?def.colsSide:def.rowsSide};
    })).sort((a,b)=>b.w*b.h-a.w*a.h);
    const fractions=[.5,0,1,.25,.75];
    searchSize:for(const size of sizes){
      const dx=room.L-size.w-2*params.wallGap,dy=room.W-size.h-2*params.wallGap;
      if(Math.min(dx,dy)<-eps)continue;
      for(const a of fractions)for(const b of fractions){
        const u={...size,x:params.wallGap+a*dx,y:params.wallGap+b*dy};
        if(valid([u])){options.push({designCode:design.code,units:[u]});break searchSize;}
      }
    }
  }
  return options;
}

// Preserve the approved catalogue codes, rotation and finishes. Only translate
// the assembly as one group. Never resize the source or transfer its approval.
export function compareApproved(frame,source,offset,params){
  const base=source.units.map(u=>({...u,x:u.x+frame.anchor.x+offset.along,y:u.y+frame.anchor.y+offset.inset}));
  const conflicts=placementIssues(frame,base,params);
  if(!conflicts.length)return {units:base,conflicts,dx:0,dy:0};
  const b=limits(base.flatMap(corners)),dx=frame.room.L-b.w-2*params.wallGap,dy=frame.room.W-b.h-2*params.wallGap;
  if(Math.min(dx,dy)<-eps)return {conflicts};
  const shifts=[];
  for(const x of [0,.5,1,.25,.75])for(const y of [0,.5,1,.25,.75]){
    const a=params.wallGap+x*dx-b.x,c=params.wallGap+y*dy-b.y;
    shifts.push({dx:a,dy:c},{dx:a,dy:0},{dx:0,dy:c});
  }
  for(const move of shifts.sort((a,b)=>Math.hypot(a.dx,a.dy)-Math.hypot(b.dx,b.dy))){
    const units=base.map(u=>({...u,x:u.x+move.dx,y:u.y+move.dy}));
    if(!placementIssues(frame,units,params).length)return {conflicts,units,...move};
  }
  return {conflicts};
}
