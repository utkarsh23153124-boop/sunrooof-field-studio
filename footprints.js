// Shared room-space polygons for 3D inspection and object placement.
import {arcFrame,loopEdges} from './curves.js';
const eps=.00001;
export function segmentPoints(w){
  if(!w.rise)return [w.start,w.end];
  const c=arcFrame(w),a=Math.atan2(w.start.y-c.y,w.start.x-c.x);
  const sweep=-4*Math.atan(2*w.rise/w.length);
  return Array.from({length:25},(_,i)=>{
    const t=a+sweep*i/24;
    return {x:c.x+c.radius*Math.cos(t),y:c.y+c.radius*Math.sin(t)};
  });
}
const range=(points,key)=>[Math.min(...points.map(p=>p[key])),Math.max(...points.map(p=>p[key]))];
export function shape(points){
  const [x,X]=range(points,'x'),[y,Y]=range(points,'y');
  return {points,x,X,y,Y,cx:(x+X)/2,cy:(y+Y)/2,edges:loopEdges(points)};
}
export function outline(path){
  if(path.radius>0)return Array.from({length:48},(_,i)=>{
    const t=Math.PI*i/24;
    return {x:path.center.x+path.radius*Math.cos(t),y:path.center.y+path.radius*Math.sin(t)};
  });
  return path.points.flatMap((start,i,pts)=>{
    const end=pts[(i+1)%pts.length],length=Math.hypot(end.x-start.x,end.y-start.y),rise=(path.bulges?.[i]||0)*length/2;
    return rise?segmentPoints({start,end,length,rise}).slice(0,-1):[start];
  });
}
// Intersect a vertical cut with a polygon. Concave plans can have several intervals.
export function slice(points,axis,at){
  const other=axis==='x'?'y':'x',hits=[];
  for(let i=0;i<points.length;i++){
    const p=points[i],q=points[(i+1)%points.length];
    if((p[axis]>at)===(q[axis]>at))continue;
    hits.push(p[other]+(q[other]-p[other])*(at-p[axis])/(q[axis]-p[axis]));
  }
  hits.sort((a,b)=>a-b);
  return hits.flatMap((v,i)=>i%2||!(hits[i+1]>v+eps)?[]:[[v,hits[i+1]]]);
}
// Between consecutive vertices and edge crossings intersection order is stable.
export function crossing(a,b){
  const l=Math.max(a.x,b.x),r=Math.min(a.X,b.X);
  if(r-l<eps||Math.min(a.Y,b.Y)-Math.max(a.y,b.y)<eps)return null;
  const cuts=[l,r,...a.points,...b.points].map(v=>v.x??v).filter(x=>x>=l&&x<=r);
  for(const {start:p,end:q} of a.edges)for(const {start:u,end:v} of b.edges){
    const dx=q.x-p.x,dy=q.y-p.y,ex=v.x-u.x,ey=v.y-u.y,d=dx*ey-dy*ex;
    if(Math.abs(d)<1e-9)continue;
    const t=((u.x-p.x)*ey-(u.y-p.y)*ex)/d,s=((u.x-p.x)*dy-(u.y-p.y)*dx)/d;
    if(t>0&&t<1&&s>0&&s<1)cuts.push(p.x+t*dx);
  }
  cuts.sort((a,b)=>a-b);
  let best=null,area=0;
  for(let i=1;i<cuts.length;i++){
    const width=cuts[i]-cuts[i-1],x=cuts[i]-width/2;
    if(width<eps)continue;
    for(const [u,v] of slice(a.points,'x',x))for(const [p,q] of slice(b.points,'x',x)){
      const lo=Math.max(u,p),hi=Math.min(v,q);
      if(hi-lo>eps&&width*(hi-lo)>area){area=width*(hi-lo);best={x,y:(lo+hi)/2};}
    }
  }
  return best;
}
