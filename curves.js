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
export function arcFrame(w){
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
  if(!a.rise)return lineCircle(a,arcFrame(b)).filter(p=>onArc(b,p));
  if(!b.rise)return lineCircle(b,arcFrame(a)).filter(p=>onArc(a,p));
  const c=arcFrame(a),e=arcFrame(b),d=dist(c,e);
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
  const c=arcFrame(w);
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
  const c=arcFrame(w);
  return [[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>({x:c.x+c.radius*x,y:c.y+c.radius*y})).filter(p=>onArc(w,p));
}

// Boundary tests use circular arcs, including on the inside of a duct bend.
export function loopEdges(points) {
  return points.map((start,i)=>{
    const end=points[(i+1)%points.length];
    return {start,end,length:dist(start,end),rise:start.rise||0};
  }).filter(e=>e.length>tolerance);
}
function pointGap(p,e){
  return e.rise?pointArcGap(p,e,arcFrame(e)):dist(p,closestOnSegment(p,e.start,e.end));
}
function hits(a,b){
  if(a.rise||b.rise)return curvedIntersections(a,b);
  const dx=a.end.x-a.start.x,dy=a.end.y-a.start.y;
  const ex=b.end.x-b.start.x,ey=b.end.y-b.start.y;
  const cross=dx*ey-dy*ex;
  if(Math.abs(cross)<1e-12)return [b.start,b.end].filter(p=>pointGap(p,a)<tolerance);
  const x=b.start.x-a.start.x,y=b.start.y-a.start.y;
  const t=(x*ey-y*ex)/cross,u=(x*dy-y*dx)/cross;
  return t>=0&&t<=1&&u>=0&&u<=1?[{x:a.start.x+dx*t,y:a.start.y+dy*t}]:[];
}
export function edgeGap(a,b){
  if(hits(a,b).length)return 0;
  let best=Math.min(pointGap(a.start,b),pointGap(a.end,b),pointGap(b.start,a),pointGap(b.end,a));
  if(!a.rise&&!b.rise)return best;
  if(!a.rise)[a,b]=[b,a];
  const c=arcFrame(a);
  if(!b.rise)return Math.min(best,pointArcGap(closestOnSegment(c,b.start,b.end),a,c));
  const d=arcFrame(b),n=dist(c,d);
  if(n>tolerance)for(const sign of [-1,1]){
    const p={x:c.x+sign*c.radius*(d.x-c.x)/n,y:c.y+sign*c.radius*(d.y-c.y)/n};
    if(onArc(a,p))best=Math.min(best,pointArcGap(p,b,d));
  }
  return best;
}
export function containsPoint(edges,p){
  // Horizontal ray crossing with half-open endpoints avoids double-counting vertices.
  let inside=false;
  for(const edge of edges){
    const a=edge.start,b=edge.end;
    if(pointGap(p,edge)<=tolerance)return true;
    if(!edge.rise){
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
      continue;
    }
    // Split at horizontal tangents so each half-open interval crosses once.
    const c=arcFrame(edge);
    const split=[a,...arcExtrema(edge).filter(q=>Math.abs(q.x-c.x)<tolerance&&dist(q,a)>tolerance&&dist(q,b)>tolerance),b];
    for(let i=1;i<split.length;i++){
      const l=split[i-1],r=split[i];
      if((l.y>p.y)===(r.y>p.y))continue;
      const dx=Math.sqrt(Math.max(0,c.radius**2-(p.y-c.y)**2));
      if(p.x<c.x+(l.x+r.x>=2*c.x?dx:-dx))inside=!inside;
    }
  }
  return inside;
}
function edgeMiddle(e,a,b){
  const p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  if(!e.rise)return p;
  const c=arcFrame(e),n=dist(c,p);
  if(n<tolerance)return c.crest;
  return {x:c.x+(p.x-c.x)*c.radius/n,y:c.y+(p.y-c.y)*c.radius/n};
}
export function boundaryFit(walls,profile){
  const closed=walls.length>=2&&dist(walls[0].start,walls.at(-1).end)<tolerance;
  const edges=profile.edges||loopEdges(profile.points);
  let mm=Infinity,wall,outside=0,beyond;
  function check(p){
    if(!closed||containsPoint(walls,p))return;
    let d=Infinity,index;
    for(const w of walls){
      const n=pointGap(p,w);
      if(n<d){d=n;index=w.index;}
    }
    if(d>outside){outside=d;beyond=index;}
  }
  if(profile.center){
    for(const w of walls){
      const d=pointGap(profile.center,w);
      if(d<mm){mm=d;wall=w.index;}
    }
    if(closed){
      outside=containsPoint(walls,profile.center)?Math.max(0,profile.radius-mm):profile.radius+mm;
      beyond=wall;
    }
    mm=Math.max(0,mm-profile.radius);
  }else for(const e of edges){
    const cuts=[e.start,e.end,...arcExtrema(e)];
    for(const w of walls){
      const d=edgeGap(w,e);
      if(d<mm){mm=d;wall=w.index;}
      if(closed&&d<tolerance)cuts.push(...hits(e,w));
    }
    // Test every interval, including concave notches between two inside vertices.
    if(closed){
      cuts.sort((p,q)=>dist(p,e.start)-dist(q,e.start));
      for(const [i,p] of cuts.entries()){
        check(p);
        if(i&&dist(cuts[i-1],p)>tolerance)check(edgeMiddle(e,cuts[i-1],p));
      }
    }
  }
  return {mm,wall,outside:outside>tolerance?outside:0,beyond,closed};
}

export {hits as edgeIntersections};
