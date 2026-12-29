// Plan geometry is always in mm, in the measured frame. Don't snap to
// the decorative wall outline, glazing bars, shadows or text.
import {arcFrame,arcExtrema,loopEdges,edgeIntersections} from './curves.js';

export const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const eps=1e-6;
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const segment=(start,end)=>({start,end,length:distance(start,end)});
export const corners=({x,y,w,h})=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const centre=b=>({x:b.x+b.w/2,y:b.y+b.h/2});

function radial(c,p,sign=1){
  const d=distance(c,p);
  if(d<eps)return null;
  return {x:c.x+(p.x-c.x)*sign*c.radius/d,y:c.y+(p.y-c.y)*sign*c.radius/d};
}
function onArc(e,p){
  const {start:a,end:b}=e;
  return p&&((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))*Math.sign(e.rise)>=-eps*e.length;
}
export function foot(e,p){
  const {start:a,end:b}=e;
  if(e.rise){
    const q=radial(arcFrame(e),p);
    if(onArc(e,q))return q;
    return distance(p,a)<=distance(p,b)?a:b;
  }
  if(e.length<eps)return a;
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
  return {x:a.x+t*dx,y:a.y+t*dy};
}

// Return both ends of the common normal, including arc/arc and endpoint
// minima. Use the pick locations as tie breakers on parallel faces.
export function shortestGap(first,second,at=first[0].start,bt=second[0].start){
  let best;
  const offer=(a,b)=>{
    const length=distance(a,b),cost=distance(at,a)+distance(bt,b);
    if(!best||length<best.length-eps||(Math.abs(length-best.length)<=eps&&cost<best.cost))
      best={a,b,length,cost};
  };
  for(const a of first)for(const b of second){
    if(a.length>eps&&b.length>eps)for(const p of edgeIntersections(a,b))offer(p,p);
    for(const p of [a.start,a.end,foot(a,at)])offer(p,foot(b,p));
    for(const p of [b.start,b.end,foot(b,bt)])offer(foot(a,p),p);
    if(a.rise&&b.rise){
      const c=arcFrame(a),d=arcFrame(b);
      for(const sign of [1,-1]){
        const q=radial(c,d,sign);
        if(onArc(a,q))offer(q,foot(b,q));
      }
    }else if(a.rise){
      const p=foot(b,arcFrame(a));offer(foot(a,p),p);
    }else if(b.rise){
      const p=foot(a,arcFrame(b));offer(p,foot(b,p));
    }
  }
  return best;
}
export function angleAt(a,b,c){
  const x=a.x-b.x,y=a.y-b.y,u=c.x-b.x,v=c.y-b.y;
  if(Math.min(distance(a,b),distance(c,b))<eps)return null;
  return Math.atan2(Math.abs(x*v-y*u),x*u+y*v)*180/Math.PI;
}
export function pathInfo(points){
  let length=0,twice=0;
  for(let i=1;i<points.length;i++)length+=distance(points[i-1],points[i]);
  if(points.length<3)return {length};
  const edges=loopEdges(points);
  for(const [i,e] of edges.entries()){
    twice+=e.start.x*e.end.y-e.end.x*e.start.y;
    const next=edges[(i+1)%edges.length];
    if(distance(next.end,foot(e,next.end))<eps||distance(e.start,foot(next,e.start))<eps)return {length};
    for(let j=i+2;j<edges.length;j++){
      if(!i&&j===edges.length-1)continue;
      if(edgeIntersections(e,edges[j]).length||edgeIntersections(edges[j],e).length)return {length};
    }
  }
  if(edges.length!==points.length||Math.abs(twice)<eps)return {length};
  return {length,area:Math.abs(twice)/2,perimeter:length+distance(points[0],points.at(-1))};
}

export function measureTargets(frame,units=[],panels=[],guides=[]){
  const targets=[];
  function add(name,edges,center,kind='object'){
    const anchors=[];
    const anchor=(p,type)=>anchors.push({x:p.x,y:p.y,type,name});
    if(center)anchor(center,'Centre');
    for(const edge of edges){
      anchor(edge.start,'End');anchor(edge.end,'End');
      if(edge.length<eps)continue;
      if(edge.rise){
        const c=arcFrame(edge);
        anchor(c.crest,'Midpoint');anchor(c,'Centre');
        for(const p of arcExtrema(edge))anchor(p,'Quadrant');
      }else anchor(midpoint(edge.start,edge.end),'Midpoint');
    }
    if(edges.length)targets.push({name,edges,anchors,kind});
  }
  const rect=(name,b,kind)=>add(name,loopEdges(corners(b)),centre(b),kind);
  units.forEach((u,i)=>rect('Frame '+(i+1)+' · '+u.code,u,'frame'));
  frame.openings.forEach(o=>add(o.name,[segment(o.start,o.end)]));
  for(const [i,o] of [...frame.obstacles,...frame.zones].entries()){
    const label=frame.obstacleLabels[i]||o.name;
    if(o.center){
      const {x,y}=o.center,r=o.radius;
      add(label,loopEdges([{x:x-r,y,rise:r},{x:x+r,y,rise:r}]),o.center);
    }else if(o.segment)add(label,[segment(...o.segment)]);
    else add(label,o.edges,o.edges.length===4?centre(o):null);
  }
  frame.edges.forEach((e,i)=>add('W'+(i+1),[e],null,'wall'));
  frame.regions?.forEach((b,i)=>rect('Area '+(i+1),b,'area'));
  panels.forEach(({bays},i)=>bays.forEach((b,j)=>rect('Frame '+(i+1)+' · Panel '+(j+1),b,'panel')));
  guideEdges(frame,guides).forEach((edge,i)=>add('Guide '+(i+1),[edge],null,'guide'));
  return targets;
}

// Reach is in model units, derived from a fixed pixel radius at the current zoom.
export function pickPoint(targets,p,reach,{from,panels=false,gap=false,exclude}={}){
  const near=[];
  let anchor,face;
  const consider=(q,type,name)=>{
    const d=distance(q,p);
    if(d<=reach&&(!anchor||d<anchor.d-eps))anchor={x:q.x,y:q.y,type,name,d};
  };
  for(const t of targets){
    if(!panels&&t.kind==='panel'||t===exclude)continue;
    if(!gap)for(const a of t.anchors)consider(a,a.type,t.name);
    for(const e of t.edges){
      if(e===exclude)continue;
      const q=foot(e,p),d=distance(q,p);
      if(d>reach)continue;
      if(!face||d<face.d-eps)face={...q,d,type:'Edge',name:t.name,edge:e,target:t};
      if(!gap&&e.length>eps){
        if(from){
          const r=foot(e,from);
          if(distance(r,e.start)>eps&&distance(r,e.end)>eps)consider(r,'Perpendicular',t.name);
        }
        near.push({e,t,d});
      }
    }
  }
  if(gap)return face;
  // Limit pair work on a zoomed-out plan with many coincident panel edges.
  const close=near.sort((a,b)=>a.d-b.d).slice(0,24);
  for(let i=0;i<close.length;i++)for(let j=0;j<i;j++){
    const a=close[i],b=close[j];
    if(a.t===b.t)continue;
    for(const q of edgeIntersections(a.e,b.e))consider(q,'Intersection',a.t.name+' × '+b.t.name);
  }
  const hit=anchor||face;
  if(hit&&face?.edge.rise&&distance(hit,face)<eps)hit.edge=face.edge;
  return hit||{...p,type:'Free point'};
}

// Transform measured coordinates to axes matching the current screen. The
// relative origin is immaterial for separation, alignment and distribution.
export function screenAxes(frame,pose){
  const angle=(pose.rotation+frame.angle)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const hx=pose.flipX?-1:1,hy=pose.flipY?-1:1;
  return {
    to:({x,y})=>({x:hx*(c*x-s*y),y:hy*(s*x+c*y)}),
    from:({x,y})=>({x:c*x*hx+s*y*hy,y:c*y*hy-s*x*hx})
  };
}
export function positionFrames(units,active,indices,axes,action,delta){
  const boxes=units.map((u,i)=>{
    const pts=corners(u).map(axes.to),xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
    const x=Math.min(...xs),y=Math.min(...ys);
    return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y,i};
  });
  const next=units.slice();
  const shift=(i,x,y)=>{
    const d=axes.from({x,y}),u=units[i];
    next[i]={...u,x:u.x+d.x,y:u.y+d.y};
  };
  if(action==='move'){
    for(const i of indices)shift(i,delta.x,delta.y);
    return next;
  }
  const axis=action[0],span=axis==='x'?'w':'h';
  const offset=(i,d)=>shift(i,axis==='x'?d:0,axis==='y'?d:0);
  const selected=indices.map(i=>boxes[i]).sort((a,b)=>a[axis]-b[axis]);
  if(action.endsWith('space')){
    if(selected.length<3)throw Error('Select at least three frames.');
    const start=selected[0][axis],end=selected.at(-1);
    const gap=(end[axis]+end[span]-start-selected.reduce((s,b)=>s+b[span],0))/(selected.length-1);
    if(gap<-eps)throw Error('Not enough space between the outside frames.');
    let pos=start;
    for(const b of selected){
      offset(b.i,pos-b[axis]);pos+=b[span]+gap;
    }
  }else{
    const ratio={start:0,mid:.5,end:1}[action.slice(1)];
    const at=b=>b[axis]+b[span]*ratio;
    for(const b of selected)offset(b.i,at(boxes[active])-at(b));
  }
  return next;
}

// Guides live in the room's coordinate system. When moving a box, any
// frame edge or centre can land on a guide. A resize only moves its grip.
export function snapGuides(guides,box,room,reach,handle='move',frames=[]){
  if(!guides?.length)return box;
  const result={...box};
  for(const [axis,size,low,high,extent] of [['x','w','w','e',room.L],['y','h','n','s',room.W]]){
    const move=handle==='move',start=handle.includes(low);
    if(!move&&!start&&!handle.includes(high))continue;
    let best=reach,delta=0;
    for(const guide of guides){
      if(guide.axis!==axis)continue;
      for(const r of move?[box,...frames]:[box]){
        for(const ratio of move?[0,.5,1]:[start?0:1]){
          const diff=guide.value-(r[axis]+ratio*r[size]);
          if(Math.abs(diff)>=best)continue;
          const origin=box[axis]+(move||start?diff:0);
          const span=box[size]+(move?0:start?-diff:diff);
          if(origin<-eps||span<1||origin+span>extent+eps)continue;
          best=Math.abs(diff);delta=diff;
        }
      }
    }
    if(move||start)result[axis]+=delta;
    if(!move)result[size]+=start?-delta:delta;
  }
  return result;
}

export function guideEdges(frame,guides){
  return guides.map(({axis,value})=>axis==='x'?
    segment({x:value,y:0},{x:value,y:frame.room.W}):
    segment({x:0,y:value},{x:frame.room.L,y:value}));
}
export function readingCSV(readings){
  const rows=[['Reading','Type','Point','Reference','Plan X (mm)','Plan Y (mm)','Segment (mm)','Total (mm)','Angle (degrees)','Area (mm2)','Perimeter (mm)']];
  const mm=n=>Number(n.toFixed(6));
  for(const [i,{ps,type}] of readings.entries()){
    const info=pathInfo(ps);
    for(const [j,p] of ps.entries()){
      const final=j===ps.length-1;
      rows.push([i+1,type,j+1,p.name||p.type,mm(p.x),mm(p.y),j?mm(distance(ps[j-1],p)):'',
        final&&['gap','distance'].includes(type)?mm(info.length):'',
        final&&type==='angle'?mm(angleAt(...ps)):'',
        final&&type==='area'?mm(info.area):'',final&&type==='area'?mm(info.perimeter):'']);
    }
  }
  return rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
}

export function annotatePlan(scene,frame,readings){
  scene={...scene,measurements:[],review:[...(scene.review||[])]};
  const trim=n=>Number(n.toFixed(3));
  for(const [i,{ps,type}] of readings.entries()){
    const id='M'+(i+1);
    const info=pathInfo(ps);
    const result=type==='angle'?trim(angleAt(...ps))+' deg':type==='area'?
      trim(info.area/1e6)+' m2, perimeter '+trim(info.perimeter)+' mm':trim(info.length)+' mm';
    const label=type==='distance'&&ps.length>2?'chain':type;
    scene.review.push(id+' · Plan '+label+' · '+result+' · '+ps.map(p=>p.name||p.type).join(' / '));
    const vertices=ps.map(p=>frame.world(p));
    if(type==='area')vertices.push(vertices[0]);
    for(let j=1;j<vertices.length;j++){
      const a=vertices[j-1],b=vertices[j];
      if(distance(a,b)>eps)scene.measurements.push({id,a,b});
    }
  }
  return scene;
}
