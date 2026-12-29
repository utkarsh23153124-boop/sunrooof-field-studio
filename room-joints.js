// Render-only cuts, in survey millimetres. Keep the original solids for
// dimensions, clash inspection and exports.
import {Shape,ShapeGeometry,Vector2} from './vendor/three/three.js';

const eps=1e-6;
const area=points=>points.reduce((sum,p,i)=>{
  const q=points[(i+1)%points.length];
  return sum+p.x*q.y-p.y*q.x;
},0)/2;
function split(points,a,b,sign){
  const inside=[],outside=[];
  const side=p=>sign*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x));
  for(let i=0;i<points.length;i++){
    const p=points[i],q=points[(i+1)%points.length],u=side(p),v=side(q);
    if(u>=-eps)inside.push(p);
    if(u<=eps)outside.push(p);
    if(u>eps&&v<-eps||u<-eps&&v>eps){
      const t=u/(u-v),cross={x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)};
      inside.push(cross);outside.push(cross);
    }
  }
  return {inside,outside};
}
const valid=points=>points.length>=3&&Math.abs(area(points))>eps;
function convexParts(points){
  const sign=Math.sign(area(points));
  if(points.every((a,i)=>{
    const b=points[(i+1)%points.length],c=points[(i+2)%points.length];
    return sign*((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))>=-eps;
  }))return [points];
  const geo=new ShapeGeometry(new Shape(points.map(p=>new Vector2(p.x,p.y))));
  const vertices=geo.attributes.position,index=geo.index.array,parts=[];
  for(let i=0;i<index.length;i+=3)parts.push([i,i+1,i+2].map(j=>({
    x:vertices.getX(index[j]),y:vertices.getY(index[j])
  })));
  geo.dispose();
  return parts;
}

// For each convex cutter retain the pieces outside its successive half
// planes. If it only touches an edge, return the original unsplit polygon.
function subtract(points,cutter){
  const sign=Math.sign(area(cutter)),pieces=[];
  let rest=points;
  for(let i=0;i<cutter.length;i++){
    const {inside,outside}=split(rest,cutter[i],cutter[(i+1)%cutter.length],sign);
    if(!valid(inside))return [points];
    if(valid(outside))pieces.push(outside);
    rest=inside;
  }
  return pieces;
}
export function visibleParts(points,cutters){
  if(!cutters.length)return [points];
  let parts=convexParts(points);
  for(const cutter of cutters){
    if(!valid(cutter))continue;
    for(const piece of convexParts(cutter))parts=parts.flatMap(p=>subtract(p,piece));
  }
  return parts;
}

export function columnParts(column,beams){
  const {lo,hi,points}=column;
  const overlaps=beams.filter(b=>b.lo<hi&&b.hi>lo&&b.X>column.x&&b.x<column.X&&b.Y>column.y&&b.y<column.Y);
  if(!overlaps.length)return null;
  const levels=[...new Set([lo,hi,...overlaps.flatMap(b=>[Math.max(lo,b.lo),Math.min(hi,b.hi)])])].sort((a,b)=>a-b);
  return levels.slice(1).flatMap((top,i)=>{
    const bottom=levels[i],cuts=overlaps.filter(b=>b.lo<top&&b.hi>bottom);
    return visibleParts(points,cuts.map(b=>b.points)).map(p=>({points:p,lo:bottom,hi:top}));
  });
}

// Transform footprints into the same local axes as the skirting on this
// particular wall segment, including reversed and curved room boundaries.
export function trimCuts(columns,a,b,wind){
  const len=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
  return columns.map(c=>c.points.map(p=>({
    x:(p.x-a.x)*dx+(p.y-a.y)*dy,y:wind*((p.y-a.y)*dx-(p.x-a.x)*dy)
  }))).filter(poly=>poly.some(p=>p.y<17)&&poly.some(p=>p.y>0)&&poly.some(p=>p.x>0)&&poly.some(p=>p.x<len));
}
