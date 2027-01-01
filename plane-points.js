// Horizontal EPT marks use plan coordinates in mm, even for the ceiling.
// The two normal distances go to the nearest edges. The box's first axis
// follows wall A. For an oblique wall B the nearest edge can be a corner.
import {boundaryFit} from './curves.js';
import {wallWinding} from './openings.js';
import {roomHeight} from './model.js';

const eps=1e-6;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const add=(a,u,d)=>({x:a.x+d*u.x,y:a.y+d*u.y});
const cross=(a,b)=>a.x*b.y-b.x*a.y;
const direction=w=>({x:(w.end.x-w.start.x)/w.length,y:(w.end.y-w.start.y)/w.length});
const normal=(u,k=1)=>({x:-k*u.y,y:k*u.x});
const signature=w=>[w.start.x,w.start.y,w.end.x,w.end.y];
const index=i=>Number.isInteger(i)&&i>=0&&i<=2000;
export const planeNames={floor:'Floor',ceiling:'Ceiling'};
export const planeClosed=walls=>walls.length>=3&&Math.hypot(walls[0].start.x-walls.at(-1).end.x,walls[0].start.y-walls.at(-1).end.y)<eps;
export const usablePair=(a,b)=>!!(a&&b&&!a.rise&&!b.rise&&Math.abs(cross(direction(a),direction(b)))>eps);
export function validatePlane(p){
  if(!['floor','ceiling'].includes(p.surface)||p.wall!=null||!index(p.first)||!index(p.second)||p.first===p.second||
    ![1,-1].includes(p.winding)||!Array.isArray(p.refs)||p.refs.length!==2||
    p.refs.some(s=>!Array.isArray(s)||s.length!==4||!s.every(Number.isFinite))||
    (p.surface==='ceiling'&&(!Number.isFinite(p.level)||p.level<=0||!['slab','ceiling','shed'].includes(p.ref))))
    throw Error('Check the surface and both reference walls.');
}
export function bindPlane(p,walls,details){
  const a=walls[p.first],b=walls[p.second];
  if(!usablePair(a,b))throw Error('Choose two straight walls that are not parallel.');
  const top=roomHeight(details);
  if(p.surface==='ceiling'&&!top)throw Error('Set the room height first.');
  return {...p,winding:wallWinding(walls),refs:[signature(a),signature(b)],
    ...p.surface==='ceiling'?{ref:top.ref,level:top.mm}:{}};
}
export function planeGeometry(p,walls,details){
  if(!planeClosed(walls))throw Error('Close the room before measuring floor or ceiling points.');
  const a=walls[p.first],b=walls[p.second],pair=[a,b],wind=wallWinding(walls);
  if(!usablePair(a,b)||wind!==p.winding||pair.some((w,i)=>signature(w).some((v,k)=>Math.abs(v-p.refs[i][k])>.001)))
    throw Error('Reference wall changed. Check both gaps and save again.');
  const top=roomHeight(details);
  if(p.surface==='ceiling'&&(p.ref!==top?.ref||Math.abs(p.level-top.mm)>.001))
    throw Error('Ceiling level changed. Check the point and save again.');
  const round=p.diameter!=null,w=round?p.diameter:p.width,d=round?p.diameter:p.height;
  if(!(w>0&&d>0&&p.gap>=0&&p.offset>=0&&[w,d,p.gap,p.offset].every(Number.isFinite)))
    throw Error('Enter all edge gaps and the size.');
  const u=direction(a),v=normal(u),n=normal(u,wind),m=normal(direction(b),wind);
  // Vector from centre to the point touched by a perpendicular tape.
  const support=t=>{
    if(round)return {x:-t.x*w/2,y:-t.y*w/2};
    const sign=x=>Math.abs(x)<1e-9?0:Math.sign(x);
    return add(add({x:0,y:0},u,-sign(dot(t,u))*w/2),v,-sign(dot(t,v))*d/2);
  };
  const s=support(n),t=support(m);
  const base=add(a.start,n,p.gap-dot(s,n));
  const center=add(base,u,(p.offset-dot(t,m)-dot(sub(base,b.start),m))/dot(u,m));
  const corner=(i,j)=>add(add(center,u,i*w/2),v,j*d/2);
  const points=round?[center]:[corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)];
  const shape=round?{points,center,radius:w/2}:{points,closed:true};
  if(boundaryFit(walls,shape).outside)throw Error('Point falls outside the room. Check the gaps and size.');
  const readings=[p.gap,p.offset].map((gap,i)=>{
    const wall=pair[i],axis=i?m:n,end=add(center,i?t:s,1),start=add(end,axis,-gap);
    const run=dot(sub(start,wall.start),direction(wall));
    if(run< -eps||run>wall.length+eps||gap>eps&&boundaryFit(walls,{edges:[{start,end,length:gap,rise:0}]}).outside)
      throw Error('Measure from a wall that faces the point directly.');
    return {start,end,gap,axis,wall:wall.index};
  });
  return {center,shape,readings,u,v,width:w,depth:d,round};
}

// Changing a reference wall should not move a finished reading. A box can
// keep its width/depth only if its first reference stays parallel.
export function gapFromWall(geometry,wall,winding){
  const n=normal(direction(wall),winding);
  const {shape,round,center}=geometry;
  const dist=q=>dot(sub(q,wall.start),n);
  const gap=round?dist(center)-shape.radius:Math.min(...shape.points.map(dist));
  return gap< -eps?null:Math.max(0,gap);
}
