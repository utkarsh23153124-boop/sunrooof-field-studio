// All lengths are inside-face measurements in millimetres. Positive rise is
// to the right of travel on the drawing's downward-positive y axis.
export function radiusFromRise(chord,rise){
  const h=Math.abs(rise);
  return chord*chord/(8*h)+h/2;
}

export function riseFromRadius(chord,radius){
  if(!(Number.isFinite(chord)&&chord>0&&Number.isFinite(radius)&&radius>=chord/2))
    throw Error('The radius must be at least half the distance between the endpoints.');
  const half=chord/2;
  return half*(half/(radius+Math.sqrt((radius-half)*(radius+half))));
}

export function rectangleWalls(width,height,radii=[0,0,0,0]){
  if(![width,height].every(n=>Number.isFinite(n)&&n>0) ||
     radii.length!==4 || !radii.every(r=>Number.isFinite(r)&&r>=0))
    throw Error('Enter the room size and a valid inside radius at each rounded corner.');
  const walls=[],rounded=radii.some(r=>r>0);
  const sides=['top','right','bottom','left'];
  for(let i=0;i<4;i++){
    const next=(i+1)%4, r=radii[next];
    const length=(i%2?height:width)-radii[i]-r;
    if(length<0)throw Error('The two corner radii exceed the '+sides[i]+' side.');
    if(length>0)walls.push({type:'wall',length,angle:i*90,rise:0,rectangle:!rounded});
    if(r)walls.push({type:'wall',length:r*Math.SQRT2,angle:i*90+45,
      rise:-r*(1-Math.SQRT1_2),curveMethod:'radius',measuredRadius:r});
  }
  return walls;
}

const tolerance=1e-6;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function frame(w){
  const dx=(w.end.x-w.start.x)/w.length,dy=(w.end.y-w.start.y)/w.length;
  const mid={x:(w.start.x+w.end.x)/2,y:(w.start.y+w.end.y)/2};
  const radius=radiusFromRise(w.length,w.rise);
  const normal=w.rise-Math.sign(w.rise)*radius;
  return {x:mid.x-dy*normal,y:mid.y+dx*normal,radius,
    crest:{x:mid.x-dy*w.rise,y:mid.y+dx*w.rise}};
}
function onArc(w,p){
  const across=((w.end.x-w.start.x)*(p.y-w.start.y)-(w.end.y-w.start.y)*(p.x-w.start.x))/w.length;
  return across*Math.sign(w.rise)>=-tolerance;
}
function lineCircle(line,c){
  const dx=(line.end.x-line.start.x)/line.length,dy=(line.end.y-line.start.y)/line.length;
  const x=c.x-line.start.x,y=c.y-line.start.y;
  const run=x*dx+y*dy,normal=Math.abs(x*dy-y*dx);
  if(normal>c.radius+tolerance)return [];
  const delta=Math.sqrt(Math.max(0,(c.radius-normal)*(c.radius+normal)));
  return [run-delta,run+delta].filter(t=>t>=-tolerance&&t<=line.length+tolerance)
    .map(t=>({x:line.start.x+dx*t,y:line.start.y+dy*t}));
}
export function curvedIntersections(a,b){
  if(!a.rise)return lineCircle(a,frame(b)).filter(p=>onArc(b,p));
  if(!b.rise)return lineCircle(b,frame(a)).filter(p=>onArc(a,p));
  const c=frame(a),e=frame(b),d=dist(c,e);
  if(d<tolerance){
    if(Math.abs(c.radius-e.radius)>tolerance)return [];
    return [a.start,a.end,b.start,b.end,c.crest,e.crest].filter(p=>onArc(a,p)&&onArc(b,p));
  }
  if(d>c.radius+e.radius+tolerance||d<Math.abs(c.radius-e.radius)-tolerance)return [];
  const run=(d*d+(c.radius-e.radius)*(c.radius+e.radius))/(2*d);
  const normal=Math.sqrt(Math.max(0,(c.radius-run)*(c.radius+run)));
  const dx=(e.x-c.x)/d,dy=(e.y-c.y)/d;
  return [-normal,normal].map(t=>({x:c.x+dx*run-dy*t,y:c.y+dy*run+dx*t})).filter(p=>onArc(a,p)&&onArc(b,p));
}

function pointArcGap(p,w,c){
  const d=dist(c,p);
  if(d===0)return c.radius;
  const projected={x:c.x+(p.x-c.x)*c.radius/d,y:c.y+(p.y-c.y)*c.radius/d};
  if(onArc(w,projected))return Math.abs(d-c.radius);
  return Math.min(dist(p,w.start),dist(p,w.end));
}

function closestOnSegment(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
  return {x:a.x+t*dx,y:a.y+t*dy};
}
function insidePolygon(p,points){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[j],b=points[i];
    if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}

// The shortest distance can occur at either endpoint, an intersection or a
// common normal between an edge and the circular face.
export function arcFootprintGap(w,path){
  const c=frame(w);
  if(path.center)return Math.max(0,pointArcGap(path.center,w,c)-path.radius);
  const points=path.points;
  if(insidePolygon(w.start,points))return 0;
  let best=Infinity;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],length=dist(a,b);
    if(length===0)continue;
    if(lineCircle({start:a,end:b,length},c).some(p=>onArc(w,p)))return 0;
    best=Math.min(best,pointArcGap(a,w,c),pointArcGap(closestOnSegment(c,a,b),w,c),
      dist(w.start,closestOnSegment(w.start,a,b)),dist(w.end,closestOnSegment(w.end,a,b)));
  }
  return best;
}

// Additional points for drawing extents. All possible horizontal/vertical extremes lie here.
export function arcExtrema(w){
  if(!w.rise)return [];
  const c=frame(w);
  return [[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>({x:c.x+c.radius*x,y:c.y+c.radius*y})).filter(p=>onArc(w,p));
}
