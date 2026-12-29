// The search works in a wall-aligned frame. Every proposed assembly is then
// checked against the actual survey, including curves and re-entrant corners.
import {arcExtrema,boundaryFit,containsPoint,edgeGap,loopEdges} from './curves.js';
import {sprinklerMark,ductFrame,outletBox,wallsFor,distance,along,closestFacePoint,gapTypes,measuredBeamDrop,obstacleClearances,resolvedDuct,bottomHeight,featureName,checkStraightBoundary} from './model.js';
import {ductClearance,ductHeightConflict,faceGuides} from './guides.js';

const eps=1e-6;
export const beamClearance=50;
export const ductSideGap=152.4;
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
  const reviews=new Set(),labels=new Map(),openings=[];
  for(const [index,f] of objects.entries()){
    const label=featureName(f)+' #'+(index+1)+' on W'+(f.wall+1);
    // Openings are distance references on the wall, not additional obstacles.
    if(gapTypes.has(f.kind)){
      const wall=walls[f.wall];
      openings.push({name:label,start:local(along(wall,f.run)),end:local(along(wall,f.run+f.span)),length:f.span});
      continue;
    }
    if(f.kind==='WallFace')throw Error(label+' · confirm the room boundary with the designer.');
    if(f.pointOnly&&!f.sprinklers?.length)throw Error(label+' · only the centre is marked. Check the size and position.');
    // A head is a measured centre and a branch is a segment. The screen
    // symbol has no physical diameter. Keep the survey review separate.
    for(const [i,h] of (f.sprinklers||[]).entries()){
      const mark=sprinklerMark(walls,f,h);
      if(!mark||![mark.p.x,mark.p.y].every(Number.isFinite)){
        reviews.add(label+' · verify sprinkler position.');continue;
      }
      const segment=[local(mark.base||mark.p),local(mark.p)];
      obstacles.push({...limits(segment),segment,edges:[],kind:'Sprinkler',name:label+' · sprinkler '+(i+1)});
      reviews.add('Designer review required · confirm sprinkler clearance and branch position before pricing.');
    }
    if(f.pointOnly)continue;
    for(const [i,o] of (f.outlets||[]).entries()){
      const host=ductFrame(walls,f);
      const pts=host&&outletBox(host,o).points.map(local);
      if(!pts||!pts.every(p=>Number.isFinite(p.x+p.y))){
        reviews.add(label+' · verify outlet position.');continue;
      }
      const bottom=bottomHeight(f,details.slab,objects);
      const level=Number.isFinite(bottom)&&Number.isFinite(o.drop)?bottom-o.drop:null;
      obstacles.push({...limits(pts),kind:'Outlet',name:label+' · outlet '+(i+1),edges:loopEdges(pts),gap:ductSideGap,bottom:level});
      reviews.add('Designer review required · confirm AC outlet access and underside before pricing.');
    }
    const {profile}=obstacleClearances(walls,objects,f);
    const outline=(profile.edges??loopEdges(profile.points)).map(e=>transformEdge(e,local));
    const center=profile.center&&local(profile.center),r=profile.radius;
    const box=center?{x:center.x-r,y:center.y-r,w:2*r,h:2*r}:limits(outline.flatMap(e=>[e.start,...arcExtrema(e)]));
    const shape={...box,kind:f.kind,name:featureName(f),edges:outline,...(center?{shape:'circle',center,radius:r}:{})};
    const bottom=bottomHeight(f,details.slab,objects);
    // Only measured, unobstructed runs are eligible. Keep their full profile for
    // side gaps even when a layout is allowed to pass underneath.
    if(!f.approximate&&!f.outlets?.length&&!f.sprinklers?.length&&Number.isFinite(bottom)){
      if(f.kind==='Beam'&&measuredBeamDrop(f,details.slab,objects)!=null&&bottom>beamClearance)
        shape.topLimit=bottom-beamClearance;
      if(f.kind==='Duct'&&bottom>ductClearance)shape.topLimit=bottom-ductClearance;
    }
    if(f.kind==='SunkenSlab'){
      // A lowered part of the structure is a height reference, not a beam.
      // Keep an unverified footprint reserved in every search.
      const drop=measuredBeamDrop(f,details.slab,objects);
      if(!f.approximate&&drop!=null&&details.slab>drop&&f.localSlab==null&&f.upperLevel==null&&
         (!f.heightReading||['slab','floor'].includes(f.heightReading.from)))shape.slabBottom=bottom;
    }
    if(f.kind==='Duct')shape.gap=ductSideGap;
    if(f.kind==='Ceiling'&&f.ceilingRole!=='exclude'){
      const full=!center&&outline.length===edges.length&&edges.every(e=>outline.some(o=>
        (distance(e.start,o.start)<eps&&distance(e.end,o.end)<eps&&Math.abs((e.rise||0)-(o.rise||0))<eps)||
        (distance(e.start,o.end)<eps&&distance(e.end,o.start)<eps&&Math.abs((e.rise||0)+(o.rise||0))<eps)));
      if(full||f.ceilingRole==='level'){
        zones.push({...shape,bottom,confirmed:f.ceilingRole==='level'});continue;
      }
    }
    labels.set(shape,{label,index});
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
  // Axis assignments in the catalogue search have a fixed budget. Never
  // give a different search priority to a column because it was added first.
  obstacles.sort((a,b)=>b.w*b.h-a.w*a.h||a.y-b.y||a.x-b.x||a.w-b.w||a.h-b.h||
    a.kind.localeCompare(b.kind)||(a.topLimit||0)-(b.topLimit||0));
  // Keep survey metadata separate from the sorted search geometry.
  const obstacleLabels=obstacles.map(o=>labels.get(o)?.label??o.name);
  const obstacleSources=obstacles.map(o=>labels.get(o)?.index);
  return {room,slab:details.slab,obstacles,obstacleLabels,obstacleSources,openings,zones,reviews:[...reviews],top,edges,world,local,angle,rectangle,anchor:local(reversed?ref.end:ref.start),reference:ref.index};
}
function intersects(u,shape,gap=0){
  if(boxGap(u,shape)>=gap+eps)return false;
  if(shape.segment){
    // Clip even a zero-length branch against the expanded product.
    const [a,b]=shape.segment;
    let lo=0,hi=1;
    for(const [low,high,x,delta] of [[u.x-gap,u.x+u.w+gap,a.x,b.x-a.x],[u.y-gap,u.y+u.h+gap,a.y,b.y-a.y]]){
      if(Math.abs(delta)<eps){if(x<=low+eps||x>=high-eps)return false;continue;}
      const t0=(low+eps-x)/delta,t1=(high-eps-x)/delta;
      lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
      if(lo>hi)return false;
    }
    return true;
  }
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
// A continuous layout has one finished plane. Test the actual outlines,
// including partial overlaps and cut-outs, before choosing its reference.
export function layoutSlab(frame,units,base=frame.slab){
  for(const o of frame.obstacles){
    if(Number.isFinite(o.slabBottom)&&units.some(u=>intersects(u,o)))base=Math.min(base,o.slabBottom);
  }
  return base;
}
function canCross(frame,o){
  if(o.kind==='SunkenSlab')return frame.previewSlabs&&Number.isFinite(o.slabBottom);
  return Number.isFinite(o.topLimit)&&
    ((o.kind==='Beam'&&frame.underBeams)||(o.kind==='Duct'&&frame.underDucts));
}
function sideGap(o,params){
  return o.kind==='Wardrobe'?params.wardrobeGap:Math.max(o.gap??0,params.obstacleGap);
}
// Compute the level for the chosen footprints only. A low beam on the opposite
// wall must not lower an unrelated design. All portions share one top plane.
export function layoutLevel(frame,units){
  const crossed=frame.obstacles.filter(o=>Number.isFinite(o.topLimit)&&canCross(frame,o)&&units.some(u=>intersects(u,o)));
  return {top:crossed.length?Math.min(...crossed.map(o=>o.topLimit)):null,
    crossings:crossed.map(o=>({kind:o.kind,name:o.name,limit:o.topLimit,
      clearance:o.kind==='Beam'?beamClearance:ductClearance}))};
}
// Marks are limits for the outer frame, not extra walls with their own inset.
export function markBox(room,a,b,existing=[]){
  const x=v=>Math.max(0,Math.min(room.L,v)),y=v=>Math.max(0,Math.min(room.W,v));
  const r=limits([{x:x(a.x),y:y(a.y)},{x:x(b.x),y:y(b.y)}]);
  if(!Number.isFinite(r.w+r.h)||Math.min(r.w,r.h)<1)throw Error('Choose two opposite corners inside the room.');
  if(existing.some(box=>boxGap(box,r)<-eps))throw Error('Areas overlap. Mark a separate area.');
  return r;
}
export const insideMark=(u,b)=>u.x>=b.x-eps&&u.y>=b.y-eps&&u.x+u.w<=b.x+b.w+eps&&u.y+u.h<=b.y+b.h+eps;
// A manually placed frame has no surrounding search area. Use its exact
// outline, so a new mark can occupy any free space between existing frames.
export function placementAreas(regions,units){
  return regions.length?regions:units.map(({x,y,w,h})=>({x,y,w,h}));
}

// Keep the old frames fixed, including their finish and orientation. A fit
// for the new rectangle alone can still fail the combined clearance checks.
export function extendPlacement(units,options,check){
  const {family,finish}=units[0];
  for(const option of options){
    if(option.designCode!==family||!option.units.length||units.length+option.units.length>2000)continue;
    const next=units.concat(option.units.map(u=>({...u,family,finish})));
    if(!check(next).issues.length)return next;
  }
}

// Replace only the frames in the resized area. Never let the optimiser
// reshuffle other areas or change the selected design family or finish.
export function refitMarkedArea(units,previous,options,check){
  const first=units.findIndex(u=>insideMark(u,previous));
  if(first<0)return;
  const {family,finish}=units[first];
  const kept=units.filter(u=>!insideMark(u,previous));
  for(const option of options){
    if(option.designCode!==family||!option.units.length||kept.length+option.units.length>2000)continue;
    const fits=option.units.map(u=>({...u,family,finish}));
    const next=[...kept.slice(0,first),...fits,...kept.slice(first)];
    if(!check(next).issues.length)return next;
  }
}

export function updateMarkedFrames(regions,next,units){
  return units.flatMap(u=>{
    const area=regions.find(r=>insideMark(u,r));
    if(!area||next.includes(area))return [u];
    // Mark editor replaces a single rectangle or removes one or more.
    if(next.length<regions.length)return [];
    const replacement=next[regions.indexOf(area)];
    const x=u.x+replacement.x-area.x,y=u.y+replacement.y-area.y;
    if(replacement.w===area.w&&replacement.h===area.h)return [{...u,x,y}];
    if(insideMark(u,replacement))return [u];
    return [{...u,x:Math.max(replacement.x,Math.min(u.x,replacement.x+replacement.w-u.w)),
      y:Math.max(replacement.y,Math.min(u.y,replacement.y+replacement.h-u.h))}];
  });
}
// Price each selected area before aggregating. Older handoffs carry
// area names only. Separate IDs keep equal display names independent.
const commercialKey=u=>u.areaId||u.area||'';
export function commercialGroups(units){
  const groups=new Map();
  for(const u of units){
    const key=JSON.stringify([commercialKey(u),u.family,u.finish]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(u);
  }
  return [...groups.values()];
}
export function placementIssues(frame,units,params,conflicts){
  const issues=[];
  const marks=frame.regions||[];
  if(marks.some(box=>!units.some(u=>insideMark(u,box))))issues.push('Every marked area needs a full product.');
  if(marks.length&&units.some(u=>!marks.some(box=>insideMark(u,box))))issues.push('Outside the marked areas.');
  for(const [index,u] of units.entries()){
    const name=u.code+' #'+(index+1);
    const fit=boundaryFit(frame.edges,{points:corners(u)});
    if(fit.outside||fit.mm+eps<params.wallGap)issues.push(name+' · '+(fit.outside?'outside the room':'too close to W'+(fit.wall+1)+' ('+Number(fit.mm.toFixed(2))+' mm)'));
    for(const [i,o] of frame.obstacles.entries()){
      if(canCross(frame,o)&&intersects(u,o))continue;
      const gap=sideGap(o,params);
      if(intersects(u,o,gap)){
        issues.push(name+' · check '+o.name+' clearance ('+gap+' mm required)');
        conflicts?.push({index,obstacle:o,gap,sourceIndex:frame.obstacleSources?.[i]});
      }
    }
    for(const v of units.slice(0,index))if(boxGap(u,v)<params.portionGap-eps)
      issues.push(name+' · too close to '+v.code);
  }
  return issues;
}
export function zoneChecks(frame,units){
  const notes=[...(frame.reviews||[])];
  const local=layoutSlab(frame,units);
  if(local<frame.slab)notes.push('Sunken slab · '+Number(local.toFixed(2))+' mm above floor. Confirm mounting and clearance before quoting.');
  if(Number.isFinite(frame.top))notes.push('Height review required · confirm finished clearance and mounting depth. Pricing is paused.');
  for(const zone of frame.zones){
    if(!units.some(u=>intersects(u,zone)))continue;
    if(!zone.confirmed)notes.push('Confirm the full false ceiling as a height reference or keep-out in Object measurements.');
    if(zone.bottom==null)notes.push('Measure the underside of '+zone.name+'.');
    else if(frame.top!=null&&frame.top>zone.bottom+eps)notes.push('Proposed top is above '+zone.name+'. Review the available height.');
  }
  return [...new Set(notes)];
}
// Try a second search inside sloping sides. This rectangle only seeds
// candidates. The real edges, including arcs, are the final authority.
function innerRegion({room,edges},gap){
  let left=0,right=room.L,top=0,bottom=room.W;
  for(const {start:a,end:b} of edges){
    const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
    if(Math.min(dx,dy)<eps)continue;
    if(dx<dy){
      if(a.x+b.x<room.L)left=Math.max(left,a.x,b.x);
      else right=Math.min(right,a.x,b.x);
    }else{
      if(a.y+b.y<room.W)top=Math.max(top,a.y,b.y);
      else bottom=Math.min(bottom,a.y,b.y);
    }
  }
  if(!left&&!top&&right===room.L&&bottom===room.W)return;
  const w=right-left-2*gap,h=bottom-top-2*gap;
  if(w>0&&h>0)return {x:left+gap,y:top+gap,w,h};
}
export function findOptions(frame,catalog,rules,engine){
  const {room,obstacles}=frame,params=engine.params(rules);
  const reserved=obstacles.filter(o=>!canCross(frame,o)).map(o=>({...o,gap:sideGap(o,params)}));
  const search=(obs,regions)=>engine.plan({room,obstacles:obs,catalog,rules,regions,colours:frame.colours}).options;
  const candidates=search(reserved,frame.regions);
  if(reserved.length>5)candidates.push(...search([...reserved].reverse(),frame.regions));
  const core=!frame.regions?.length&&!frame.rectangle&&innerRegion(frame,params.wallGap);
  if(core)candidates.push(...search(reserved,[core]));
  const options=[];
  for(const design of catalog.designs){
    const valid=u=>!placementIssues(frame,u,params).length;
    const choices=candidates.filter(o=>o.designCode===design.code)
      .flatMap(o=>[o,...(o.alternatives||[])]).filter(o=>valid(o.units));
    if(choices.length){
      // Prefer coverage, then the catalogue's own ranking. Identical arrangements
      // returned by a second search should not occupy another choice.
      const signatures=new Set();
      for(const {units} of choices.sort((a,b)=>consoleCount(b.units)-consoleCount(a.units))){
        const signature=layoutSignature(units);
        if(signatures.has(signature))continue;
        signatures.add(signature);
        options.push({designCode:design.code,units});
        if(signatures.size===3)break;
      }
      continue;
    }
    // An irregular wall or an L-shaped service can defeat a box search.
    // Try real catalogue sizes at a bounded set of extra locations.
    if(frame.rectangle&&!obstacles.some(o=>o.edges.length!==4||o.edges.some(e=>e.rise||Math.abs(e.start.x-e.end.x)>eps&&Math.abs(e.start.y-e.end.y)>eps)))continue;
    const sizes=design.sizes.flatMap(size=>[false,true].map(rotated=>{
      const def=engine.outerOf(size,frame.colours?.[design.code]??design.colours[0].code);
      return {code:size.code,rotated,w:rotated?def.rowsSide:def.colsSide,h:rotated?def.colsSide:def.rowsSide};
    })).sort((a,b)=>b.w*b.h-a.w*a.h);
    const fractions=[.5,0,1,.25,.75];
    const picks=[];
    for(const r of frame.regions?.length?frame.regions:[{x:0,y:0,w:room.L,h:room.W}]){
      const x=Math.max(r.x,params.wallGap),y=Math.max(r.y,params.wallGap);
      const right=Math.min(r.x+r.w,room.L-params.wallGap),bottom=Math.min(r.y+r.h,room.W-params.wallGap);
      searchSize:for(const size of sizes){
        const dx=right-x-size.w,dy=bottom-y-size.h;
        if(Math.min(dx,dy)<-eps)continue;
        for(const a of fractions)for(const b of fractions){
          const u={...size,x:x+a*dx,y:y+b*dy};
          if(picks.some(v=>boxGap(u,v)<params.portionGap-eps))continue;
          if(!placementIssues({...frame,regions:[r]},[u],params).length){picks.push(u);break searchSize;}
        }
      }
    }
    if(picks.length&&valid(picks))options.push({designCode:design.code,units:picks});
  }
  return options;
}

// Preserve the approved catalogue codes, rotation and finishes. Only translate
// the assembly as one group. Never resize the source or transfer its approval.
export function compareApproved(frame,source,offset,params){
  const base=source.units.map(u=>({...u,x:u.x+frame.anchor.x+offset.along,y:u.y+frame.anchor.y+offset.inset}));
  const conflicts=placementIssues(frame,base,params);
  if(!conflicts.length)return {units:base,conflicts,dx:0,dy:0};
  return translateToFit(frame,base,params,conflicts,units=>!placementIssues(frame,units,params).length);
}

// Both approved and edited layouts use the same bounded position search.
// The caller must verify the entire layout, including heights and area limits.
function translateToFit(frame,base,params,conflicts,accept){
  const b=limits(base.flatMap(corners)),dx=frame.room.L-b.w-2*params.wallGap,dy=frame.room.W-b.h-2*params.wallGap;
  if(Math.min(dx,dy)<-eps)return {conflicts};
  const shifts=[];
  // Include the smallest move to the room inset and nearby obstacle faces.
  // The older grid alone can move a design much farther than necessary.
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const x0=params.wallGap-b.x,y0=params.wallGap-b.y;
  const nearestX=clamp(0,x0,x0+dx),nearestY=clamp(0,y0,y0+dy);
  shifts.push({dx:nearestX,dy:nearestY});
  const faces=[];
  for(const o of frame.obstacles){
    const gap=sideGap(o,params);
    for(const u of base){
      if(boxGap(u,o)>=gap-eps)continue;
      for(const x of [o.x-u.x-u.w-gap,o.x+o.w+gap-u.x])
        if(x>=x0-eps&&x<=x0+dx+eps)faces.push({dx:x,dy:nearestY});
      for(const y of [o.y-u.y-u.h-gap,o.y+o.h+gap-u.y])
        if(y>=y0-eps&&y<=y0+dy+eps)faces.push({dx:nearestX,dy:y});
    }
  }
  const byDistance=(a,b)=>Math.hypot(a.dx,a.dy)-Math.hypot(b.dx,b.dy);
  shifts.push(...faces.sort(byDistance).slice(0,32));
  for(const x of [0,.5,1,.25,.75])for(const y of [0,.5,1,.25,.75]){
    const a=params.wallGap+x*dx-b.x,c=params.wallGap+y*dy-b.y;
    shifts.push({dx:a,dy:c},{dx:a,dy:0},{dx:0,dy:c});
  }
  // An L-shaped obstruction can require a shift on both axes.
  const xs=[...new Set(faces.map(m=>m.dx))].slice(0,8);
  const ys=[...new Set(faces.map(m=>m.dy))].slice(0,8);
  for(const dx of xs)for(const dy of ys)shifts.push({dx,dy});
  const seen=new Set();
  for(const move of shifts.sort(byDistance)){
    const key=move.dx+','+move.dy;
    if(seen.has(key))continue;
    seen.add(key);
    const units=base.map(u=>({...u,x:u.x+move.dx,y:u.y+move.dy}));
    if(accept(units))return {conflicts,units,...move};
  }
  return {conflicts};
}

export function suggestAdjustment(frame,units,params,indices,accept){
  const all=units.map((_,i)=>i);
  const affected=[...new Set(indices)];
  // Keep unaffected frames fixed where possible. Fall back to translating
  // the group as one, never to a different size, rotation or finish.
  const groups=affected.length&&affected.length<all.length?[affected,all]:[all];
  for(const group of groups){
    let result;
    translateToFit(frame,group.map(i=>units[i]),params,[],moved=>{
      const next=units.slice();
      group.forEach((i,k)=>next[i]=moved[k]);
      if(!accept(next))return false;
      result=next;
      return true;
    });
    if(result)return result;
  }
}

// Try existing arrangements first. Rotation is a rigid quarter-turn about
// the footprint centre, with no change to product, finish or console count.
function quarterTurn(units,sign){
  const b=limits(units.flatMap(corners)),cx=b.x+b.w/2,cy=b.y+b.h/2;
  return units.map(u=>({...u,x:cx-sign*(u.y+u.h/2-cy)-u.h/2,
    y:cy+sign*(u.x+u.w/2-cx)-u.w/2,w:u.h,h:u.w,rotated:!u.rotated}));
}
const consoleCount=units=>units.reduce((sum,u)=>sum+u.consoles,0);
export function matchLayout(frame,source,offset,catalog,rules,engine){
  const params=engine.params(rules);
  const original=compareApproved(frame,source,offset,params);
  const conflicts=original.conflicts;
  if(original.units)return {conflicts,options:[{...original,change:conflicts.length?'shift':'original'}]};
  for(const sign of [1,-1]){
    const turned=compareApproved(frame,{units:quarterTurn(source.units,sign)},offset,params);
    if(turned.units)return {conflicts,options:[{...turned,change:'rotate',degrees:sign*90}]};
  }

  // Mixed finishes and families require an explicit redesign. Never replace
  // those groups with a single default finish from the catalogue.
  const {family,finish}=source.units[0];
  if(!source.units.every(u=>u.family===family&&u.finish===finish&&commercialKey(u)===commercialKey(source.units[0])))return {conflicts,options:[]};
  const design=catalog.designs.find(d=>d.code===family);
  const count=consoleCount(source.units);
  const sizes=design.sizes.filter(s=>s.consoles<=count);
  const colour=design.colours.find(c=>c.code===finish);
  const selected={...design,sizes,colours:[colour]};
  const options=[];
  const accept=units=>{
    const total=consoleCount(units);
    if(!units.length||total>count||placementIssues(frame,units,params).length)return;
    options.push({units:units.map(u=>({...u,family,finish,areaId:source.units[0].areaId,area:source.units[0].area})),change:total===count?'rearrange':'smaller'});
  };
  // A different grid can preserve the purchased count. Keep the smaller
  // catalogue candidates too, since coverage ranking can favour many units.
  const obstacles=frame.obstacles.filter(o=>!canCross(frame,o)).map(o=>({...o,gap:sideGap(o,params)}));
  const result=engine.plan({room:frame.room,obstacles,catalog:{designs:[selected]},colours:{[family]:finish},rules});
  for(const best of result.options)
    for(const layout of [best,...best.alternatives||[]])accept(layout.units);
  const b=limits(source.units.flatMap(corners));
  for(const size of [...sizes].sort((a,b)=>b.consoles-a.consoles)){
    if(options.some(o=>consoleCount(o.units)>=size.consoles))break;
    const shape=engine.outerOf(size,finish);
    for(const rotated of [source.units[0].rotated,!source.units[0].rotated]){
      const w=rotated?shape.rowsSide:shape.colsSide,h=rotated?shape.colsSide:shape.rowsSide;
      const unit={code:size.code,cols:size.cols,rows:size.rows,consoles:size.consoles,rotated,w,h,
        x:b.x+(b.w-w)/2,y:b.y+(b.h-h)/2};
      const fit=compareApproved(frame,{units:[unit]},offset,params);
      if(fit.units){accept(fit.units);break;}
    }
  }
  options.sort((a,b)=>consoleCount(b.units)-consoleCount(a.units));
  return {conflicts,options:options.slice(0,1)};
}

// Retain the normal side-clearance options alongside the extra crossing
// options. A crossing changes the required mounting level even at the same XY.
export function previewLayouts(frame,catalog,rules,engine,{source,offset,underBeams=false,minimum=defaultMinimum}={}){
  const modes=[frame];
  if(frame.obstacles.some(o=>o.kind==='Duct'&&Number.isFinite(o.topLimit)))
    modes.push({...frame,underDucts:true});
  if(underBeams&&frame.obstacles.some(o=>o.kind==='Beam'&&Number.isFinite(o.topLimit))){
    const withDucts=modes.length>1;
    modes.push({...frame,underBeams:true});
    if(withDucts)modes.push({...frame,underDucts:true,underBeams:true});
  }
  if(!source&&frame.obstacles.some(o=>Number.isFinite(o.slabBottom)))
    modes.push(...modes.map(m=>({...m,previewSlabs:true})));
  const options=[],seen=new Set(),rejected=new Set(),counts=new Map();
  let conflicts=[];
  for(const mode of modes){
    const result=source?matchLayout(mode,source,offset,catalog,rules,engine):
      {options:findOptions(mode,catalog,rules,engine)};
    if(result.conflicts)conflicts=result.conflicts;
    for(const candidate of result.options){
      const {units}=candidate;
      const key=layoutSignature(units);
      if(seen.has(key))continue;
      seen.add(key);
      const level=layoutLevel(mode,units);
      if(level.top!=null){
        const check=heightCheck(null,level.top,[],minimum);
        if(check.blocked){rejected.add(check.reason);continue;}
      }
      if(!source){
        const drop=catalog.designs.find(d=>d.code===candidate.designCode)?.installationDrop;
        const check=layoutHeight(mode,units,level.top,[drop],minimum);
        if(check.blocked||check.finished!=null&&check.reason){
          rejected.add(check.reason);continue;
        }
        const conflict=zoneChecks({...mode,top:level.top},units).find(s=>s.startsWith('Proposed top is above'));
        if(conflict){rejected.add(conflict);continue;}
        const beneath=layoutSlab(mode,units)<mode.slab;
        const key=candidate.designCode+'-'+[...new Set(level.crossings.map(c=>c.kind))].sort().join()+(beneath?'-sunken':'');
        if(counts.get(key)>=3)continue;
        counts.set(key,(counts.get(key)||0)+1);
      }
      options.push({...candidate,...level});
    }
    if(source&&options.some(o=>o.change==='original'&&!o.crossings.length))break;
  }
  if(source){
    const priority=['original','shift','rotate','rearrange','smaller'];
    options.sort((a,b)=>priority.indexOf(a.change)-priority.indexOf(b.change)||
      consoleCount(b.units)-consoleCount(a.units)||Math.hypot(a.dx??0,a.dy??0)-Math.hypot(b.dx??0,b.dy??0));
    // Once the approved count fits, do not offer a needless reduction.
    if(options.length)return {conflicts,rejected:[...rejected],options:options.filter(o=>consoleCount(o.units)===consoleCount(options[0].units))};
  }
  return {conflicts,options,rejected:[...rejected]};
}

// Minimum finished floor-to-ceiling height. The catalogue drop is from
// structural slab. It cannot stand in for the depth of a lowered assembly.
export const defaultMinimum=8*304.8;
export function heightCheck(slab,top,drops,minimum=defaultMinimum){
  if(!Number.isFinite(minimum)||minimum<=0)throw Error('Enter a positive minimum finished height.');
  if(Number.isFinite(top)){
    if(top<=minimum+eps)return {blocked:true,reason:'SUNROOOF top '+Number(top.toFixed(2))+' mm cannot provide the minimum finished height of '+minimum+' mm.'};
    return {pending:true};
  }
  if(!Number.isFinite(slab)||!drops.length||!drops.every(d=>Number.isFinite(d)&&d>0))
    return {reason:'Check the slab height and catalogue drop before pricing.'};
  const finished=slab-Math.max(...drops);
  return {finished,reason:finished+eps<minimum?'Below the minimum finished height. Review the room height before pricing.':''};
}

// A draft is a request to replay a selection. Never import its computed
// prices, heights or clearance results as approval.
export function readPostSelection(file,frame,catalog,hasLink){
  const {mode,regions,placements,underBeams,minimum=defaultMinimum,billing='',referenceWall}=file;
  // A search with no fit stores the user's constraints, never a priceable layout.
  const pending=file.pendingFit===true&&file.review===true;
  if(file.pendingFit&&!pending)throw Error('Invalid layout review state.');
  if(file.format!=='sunrooof-measured-post-v1'||file.units!=='mm'||
    !['auto','size','marked','approved'].includes(mode)||(mode==='approved'&&!hasLink)||
    !Number.isFinite(minimum)||minimum<=0||minimum>50000||
    !['','separate','together'].includes(billing)||typeof underBeams!=='boolean'||
    !Array.isArray(regions)||regions.length>200||!!regions.length!==(mode==='marked')||
    !Array.isArray(placements)||(!placements.length&&(!pending||file.adjusted))||placements.length>2000)
    throw Error('Invalid post draft settings.');
  const boxes=[];
  for(const r of regions){
    if(![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.x<0||r.y<0||r.w<1||r.h<1||
      r.x+r.w>frame.room.L+eps||r.y+r.h>frame.room.W+eps)throw Error('Invalid saved area.');
    boxes.push(markBox(frame.room,r,{x:r.x+r.w,y:r.y+r.h},boxes));
  }
  const colours={};
  for(const d of catalog.designs){
    const code=file.colours?.[d.code];
    if(d.colours.some(c=>c.code===code))colours[d.code]=code;
  }
  for(const u of placements){
    if(![u.x,u.y,u.w,u.h].every(Number.isFinite)||u.w<=0||u.h<=0||typeof u.rotated!=='boolean')
      throw Error('Invalid saved product dimensions.');
    if(mode!=='approved'&&catalog.designs.find(d=>d.code===u.family)?.colours.some(c=>c.code===u.finish))
      colours[u.family]=u.finish;
  }
  if(file.adjusted&&(!['auto','marked'].includes(mode)||file.adjusted!==true))throw Error('Invalid adjustment mode.');
  if((mode==='size'||file.adjusted)&&placements.some(u=>u.family!==placements[0].family||u.finish!==placements[0].finish))
    throw Error('Check the design and finish in this custom layout.');
  return {mode,regions:boxes,colours,minimum,billing,underBeams,family:placements[0]?.family,restore:pending?undefined:placements,
    manual:mode==='size'?placements:[],adjusted:file.adjusted?placements:null,
    stale:referenceWall!==frame.reference||file.catalogRevision!==catalog.geometryRevision};
}
export function sameSelection(saved,units){
  return saved.length===units.length&&saved.every((u,i)=>{
    const v=units[i];
    return ['family','code','finish','rotated'].every(k=>u[k]===v[k])&&
      ['x','y','w','h'].every(k=>Math.abs(u[k]-v[k])<eps);
  });
}

function layoutSignature(units){
  return JSON.stringify(units.map(u=>[u.code,!!u.rotated,...[u.x,u.y,u.w,u.h].map(v=>Math.round(v*1000))]).sort());
}

export function searchSizes(catalog,input){
  const text=input.toLowerCase().trim().replace(/(\d)\s*(?:x|×|\*|by|cross|-)\s*(\d)/g,'$1x$2');
  const tokens=text.split(/\s+/).filter(Boolean);
  return catalog.designs.flatMap(d=>d.sizes.filter(s=>{
    const size=s.cols+'x'+s.rows;
    const names=[d.code,d.name,s.code,d.code==='GR'?'modern':''].join(' ').toLowerCase();
    return tokens.every(t=>/^\d+x\d+$/.test(t)?size===t:size.startsWith(t)||names.split(' ').some(n=>n.startsWith(t)));
  }).map(s=>({family:d.code,size:s})));
}

// Reconstruct dimensions from the catalogue on every edit and file import.
// Only the centre, the orientation and the product selection are user inputs.
export function exactProduct(catalog,engine,{family,code,finish,rotated=false},centre){
  const d=catalog.designs.find(d=>d.code===family),size=d?.sizes.find(s=>s.code===code);
  if(!size||!d.colours.some(c=>c.code===finish)||![centre.x,centre.y].every(Number.isFinite))
    throw Error('Select an available size and finish.');
  const {colsSide,rowsSide}=engine.outerOf(size,finish);
  const w=rotated?rowsSide:colsSide,h=rotated?colsSide:rowsSide;
  return {family,code,finish,rotated,w,h,x:centre.x-w/2,y:centre.y-h/2,
    cols:size.cols,rows:size.rows,consoles:size.consoles};
}
export function layoutHeight(frame,units,top,drops,minimum,slab=frame.slab){
  const local=layoutSlab(frame,units,slab);
  if(local<slab){
    const check=heightCheck(local,null,drops,minimum);
    if(check.reason)return {...check,blocked:true,reason:check.reason+' Sunken slab at '+Number(local.toFixed(2))+' mm.'};
    if(top==null)return {...check,pending:true};
    if(top>local+eps)return {blocked:true,reason:'Proposed top is above the sunken slab.'};
  }
  return heightCheck(local,top,drops,minimum);
}
export function checkExact(frame,units,params,slab,drop,minimum){
  const issues=placementIssues(frame,units,params);
  const level=layoutLevel(frame,units);
  const height=layoutHeight(frame,units,level.top,[drop],minimum,slab);
  if(height.reason)issues.push(height.reason);
  issues.push(...zoneChecks({...frame,top:level.top},units).filter(s=>s.startsWith('Proposed top is above')));
  return {...level,issues};
}

// Wall readings use the same centre rays as the survey. Distances to
// objects are shortest edge-to-edge distances, including off-axis objects.
export function productGaps(frame,units,index){
  const unit=units[index],points=corners(unit),outline=loopEdges(points);
  const walls=faceGuides(frame.edges,{points});
  const marked=frame.regions?.find(r=>insideMark(unit,r));
  const margins=marked?[unit.x-marked.x,marked.x+marked.w-unit.x-unit.w,
    unit.y-marked.y,marked.y+marked.h-unit.y-unit.h].map(v=>Math.max(0,v)):null;
  const fit=boundaryFit(frame.edges,{points});
  const nearest=(edges)=>Math.min(...outline.flatMap(a=>edges.map(b=>edgeGap(a,b))));
  const wallDistances=frame.edges.map(edge=>({wall:edge.index,mm:nearest([edge])}));
  const objects=frame.obstacles.map((o,i)=>{
    let mm;
    if(intersects(unit,o))mm=0;
    else if(o.center)mm=Math.max(0,Math.hypot(Math.max(unit.x-o.center.x,0,o.center.x-unit.x-unit.w),
      Math.max(unit.y-o.center.y,0,o.center.y-unit.y-unit.h))-o.radius);
    else if(o.segment){
      const [a,b]=o.segment;
      mm=distance(a,b)<eps?Math.hypot(Math.max(unit.x-a.x,0,a.x-unit.x-unit.w),Math.max(unit.y-a.y,0,a.y-unit.y-unit.h)):
        nearest([{start:a,end:b,length:distance(a,b)}]);
    }else mm=nearest(o.edges);
    const vertical=Number.isFinite(o.topLimit)&&canCross(frame,o)&&intersects(unit,o)&&Number.isFinite(frame.top)
      ?o.topLimit+(o.kind==='Beam'?beamClearance:ductClearance)-frame.top:null;
    return {name:frame.obstacleLabels?.[i]??o.name,mm,vertical};
  });
  for(const opening of frame.openings||[])objects.push({name:opening.name,mm:nearest([opening])});
  for(const [i,u] of units.entries())if(i!==index)objects.push({name:'Portion '+(i+1)+' · '+u.code,
    mm:Math.hypot(Math.max(u.x-unit.x-unit.w,unit.x-u.x-u.w,0),Math.max(u.y-unit.y-unit.h,unit.y-u.y-u.h,0))});
  return {walls,wallDistances,fit,margins,objects:objects.sort((a,b)=>a.mm-b.mm||(a.vertical??0)-(b.vertical??0))};
}

// Alignment references are points in the measured frame. A pair fixes one
// axis. Keep those points fixed during a preview, even if the product moves.
export function alignmentBox(units,index){
  const boxes=index===null?units:[units[index]];
  return limits(boxes.flatMap(corners));
}
const sides=['Left','Right','Top','Bottom'];
const axisOf=i=>i<2?'x':'y';
const endsOf=b=>[b.x,b.x+b.w,b.y,b.y+b.h];
const midEdge=(b,i)=>i<2?{x:endsOf(b)[i],y:b.y+b.h/2}:{x:b.x+b.w/2,y:endsOf(b)[i]};
const obstacleName=(frame,i)=>(frame.obstacleLabels?.[i]||frame.obstacles[i].name).replace(/ on W\d+/,'');
function alignmentObjects(frame,units,index){
  const objects=frame.obstacles.map((o,i)=>({...o,label:obstacleName(frame,i)}));
  if(index!==null)units.forEach((u,i)=>{
    if(i!==index)objects.push({...u,portion:i,label:'Portion '+(i+1),edges:loopEdges(corners(u))});
  });
  return objects;
}
export function alignmentReferences(frame,units,index,source='nearest',objectRefs=null){
  const box=alignmentBox(units,index);
  if(source==='mark'){
    const r=frame.regions?.find(b=>insideMark(box,b));
    if(!r)throw Error('Choose one portion inside a marked area.');
    return sides.map((_,i)=>({...midEdge(r,i),label:'Mark',kind:'mark'}));
  }
  const refs=faceGuides(frame.edges,{points:corners(box)}).map(g=>
    g.end?{...g.end,label:'W'+(g.wall+1),kind:'wall'}:null);
  if(source==='walls')return refs;
  for(const o of alignmentObjects(frame,units,index)){
    // Where a short obstacle misses the centre line, measure in the shared
    // strip of the two footprints. Ray hits use the measured profile.
    for(let i=0;i<4;i++){
      const axis=axisOf(i),cross=i<2?'y':'x',span=i<2?'h':'w',sign=i%2?1:-1;
      const near=midEdge(box,i);
      const lo=Math.max(o[cross],box[cross]),hi=Math.min(o[cross]+o[span],box[cross]+box[span]);
      if(hi-lo<eps)continue;
      if(sign===1?o[axis]<near[axis]-eps:o[axis]+o[i<2?'w':'h']>near[axis]+eps)continue;
      if(near[cross]<=lo||near[cross]>=hi)near[cross]=(lo+hi)/2;
      let end;
      if(o.center){
        const delta=o.radius**2-(o.center[cross]-near[cross])**2;
        if(delta>=0)end={...near,[axis]:o.center[axis]-sign*Math.sqrt(delta)};
      }else{
        const edges=o.segment?[{start:o.segment[0],end:o.segment[1]}]:o.edges;
        end=faceGuides(edges,{points:[near]})[i].end;
      }
      if(!end)continue;
      const ref={...end,label:o.label,kind:'object',portion:o.portion};
      if(objectRefs)objectRefs.set(o.label,{side:i,ref,mm:sign*(end[axis]-near[axis])});
      if(!refs[i]||sign*(end[axis]-refs[i][axis])<-eps)refs[i]=ref;
    }
  }
  return refs;
}
// Keep both sets of references. Moving a frame relative to a beam and
// moving it relative to the wall behind that beam are different edits.
export function placementGuides(frame,units,index,objectRefs){
  const box=units[index];
  const wallRefs=alignmentReferences(frame,units,index,'walls');
  const refs=alignmentReferences(frame,units,index,'nearest',objectRefs);
  const nearest=alignmentGaps(box,refs);
  const walls=alignmentGaps(box,wallRefs);
  const dimensions=[];
  for(const [i,wall] of walls.entries()){
    const near=nearest[i];
    const paired=near.end?.kind==='object'&&!!wall.end;
    if(wall.end)dimensions.push({...wall,paired});
    if(near.end?.kind==='object')dimensions.push({...near,paired});
  }
  return {wallRefs,refs,nearest,dimensions};
}
export function pickAlignmentPoint(frame,units,index,p,reach){
  let ref=null,best=reach;
  const offer=(q,label,kind)=>{
    const d=distance(p,q);
    if(d<best){best=d;ref={...q,label,kind};}
  };
  const onEdge=(e,label,kind)=>offer(distance(e.start,e.end)<eps?e.start:closestFacePoint(e,p),label,kind);
  for(const e of frame.edges)onEdge(e,'W'+(e.index+1),'wall');
  for(const o of alignmentObjects(frame,units,index)){
    if(o.center){
      const d=distance(o.center,p)||1;
      offer({x:o.center.x+(p.x-o.center.x)*o.radius/d,y:o.center.y+(p.y-o.center.y)*o.radius/d},o.label,'object');
    }else if(o.segment)onEdge({start:o.segment[0],end:o.segment[1]},o.label,'object');
    else for(const e of o.edges)onEdge(e,o.label,'object');
  }
  for(const r of frame.regions||[])for(const e of loopEdges(corners(r)))onEdge(e,'Mark','mark');
  return ref||{x:Math.round(p.x),y:Math.round(p.y),kind:'point',label:'Picked point'};
}
export function alignmentGaps(box,refs){
  return endsOf(box).map((edge,i)=>{
    const end=refs[i],axis=axisOf(i);
    if(!end)return {side:sides[i]};
    const mm=(end[axis]-edge)*(i%2?1:-1);
    return {start:{x:end.x,y:end.y,[axis]:edge},end,side:sides[i],mm:Math.abs(mm)<eps?0:mm};
  });
}
export function alignProducts(units,index,refs,mode,gap){
  const box=alignmentBox(units,index),delta={x:0,y:0};
  if(Number.isInteger(mode)){
    if(!refs[mode]||!Number.isFinite(gap)||gap<0)throw Error('Choose an edge and enter a gap of zero or more.');
    const axis=axisOf(mode);
    delta[axis]=refs[mode][axis]+gap*(mode%2?-1:1)-endsOf(box)[mode];
  }else{
    if(!['x','y','both'].includes(mode))throw Error('Choose a direction.');
    for(const i of [0,2]){
      const axis=axisOf(i);
      if(mode!=='both'&&mode!==axis)continue;
      const a=refs[i]?.[axis],b=refs[i+1]?.[axis],span=i===0?box.w:box.h;
      if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('Set both opposite points first.');
      if(b-a<span-eps)throw Error('Too little space between the '+sides[i].toLowerCase()+' and '+sides[i+1].toLowerCase()+' points.');
      delta[axis]=(a+b-span)/2-box[axis];
    }
  }
  return units.map((u,i)=>index===null||i===index?{...u,x:u.x+delta.x,y:u.y+delta.y}:u);
}

// A straight run may have mitred ends. Its centre is halfway between the
// two end midpoints, not necessarily the centre of the bounding rectangle.
export function alignUnder(units,index,run){
  if(!['Beam','Duct'].includes(run.kind)||run.edges?.length!==4||run.edges.some(e=>e.rise)||
    !Number.isFinite(run.topLimit))throw Error('Choose a straight, measured beam or duct without fittings.');
  const box=alignmentBox(units,index);
  const dx=run.edges.reduce((sum,e)=>sum+e.start.x/4,0)-box.x-box.w/2;
  const dy=run.edges.reduce((sum,e)=>sum+e.start.y/4,0)-box.y-box.h/2;
  return units.map((u,i)=>index===null||i===index?{...u,x:u.x+dx,y:u.y+dy}:u);
}

// Translate parallel to the wall, preserving the perpendicular distance to it.
export function alignWithOpening(units,index,{start,end}){
  const box=alignmentBox(units,index);
  const dx=end.x-start.x,dy=end.y-start.y,lengthSq=dx*dx+dy*dy;
  if(!(lengthSq>eps*eps))throw Error('Check the opening width.');
  const x=(start.x+end.x-box.w)/2-box.x,y=(start.y+end.y-box.h)/2-box.y;
  const t=(x*dx+y*dy)/lengthSq;
  return units.map((u,i)=>index===null||i===index?{...u,x:u.x+t*dx,y:u.y+t*dy}:u);
}

// Available travel inside the original mark. Obstacle and height rules
// are evaluated separately on the resulting placement.
export function markedGapRange(frame,box,reading){
  const mark=frame.regions?.find(r=>insideMark(box,r));
  if(!mark)return null;
  const side=sides.indexOf(reading.side),edges=endsOf(box),bounds=endsOf(mark);
  const near=Math.abs(edges[side]-bounds[side]);
  const far=Math.abs(edges[side^1]-bounds[side^1]);
  return {min:Math.max(0,reading.mm-near),max:reading.mm+far};
}

// Both pickers resolve to real catalogue entries. Typed sizes are upper
// bounds, never instructions to scale a console or ignore its finish.
export function placementChoices(catalog,engine,{family,colours={},query='',width,length,grid,preferRotated=false}={}){
  const rows=[];
  for(const {family:code,size} of searchSizes(catalog,query)){
    if(family&&family!==code||grid&&(grid.cols!==size.cols||grid.rows!==size.rows))continue;
    const design=catalog.designs.find(d=>d.code===code);
    const finish=colours[code]||design.colours[0].code;
    const {colsSide:w,rowsSide:h}=engine.outerOf(size,finish);
    const fits=(x,y)=>(width==null||x<=width+eps)&&(length==null||y<=length+eps);
    const normal=fits(w,h),turned=fits(h,w);
    if(!normal&&!turned)continue;
    const rotated=!normal||preferRotated&&turned;
    rows.push({design,size,spec:{family:code,code:size.code,finish,rotated},w:rotated?h:w,h:rotated?w:h});
  }
  if(!grid)rows.sort((a,b)=>b.w*b.h-a.w*a.h);
  return rows;
}
