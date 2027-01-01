// Lightweight navigation in survey mm. Nothing here writes to the survey.
import {closestFacePoint} from './model.js';
import {walkable} from './room-inspect.js';
import {wallWinding} from './openings.js';

const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Camera looks from inside. Keep screen left identical to the CAD elevation.
export function wallFrame(walls,index){
  const wall=walls[index];
  if(!wall)return null;
  const {start:a,end:b}=wall,wind=wallWinding(walls);
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,
    az:Math.atan2(-wind*(b.y-a.y),wind*(b.x-a.x)),wind};
}

// Distance to the nearest wall or solid. Skip obstacle polygons outside
// the query box. Curved walls use the survey arc, not a display chord.
export function floorRouter(model,outline){
  const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const step=Math.max(95,Math.max(w,h)/64);
  const cols=Math.ceil(w/step)+1,rows=Math.ceil(h/step)+1;
  function clearance(p,limit=Infinity){
    let gap=limit;
    function scan(edges){
      for(const e of edges){
        const a=e.start,b=e.end;
        if(!e.rise){
          const dx=b.x-a.x,dy=b.y-a.y;
          const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
          const X=p.x-a.x-dx*t,Y=p.y-a.y-dy*t;
          const d=X*X+Y*Y;
          if(d<gap*gap)gap=Math.sqrt(d);
        }else gap=Math.min(gap,length(p,closestFacePoint(e,p)));
      }
    }
    scan(model.plan.walls);
    for(const o of model.items){
      if(o.x>p.x+gap||o.X<p.x-gap||o.y>p.y+gap||o.Y<p.y-gap)continue;
      scan(o.edges);
    }
    return gap;
  }
  // A clearance disc cannot cross any edge. Advance within that disc and
  // retest, including between diagonal grid nodes and after shortcutting.
  function clearLine(a,b,r){
    const d=length(a,b);
    if(!d)return true;
    for(let s=0,n=0;s<d&&n<256;n++){
      const margin=clearance(mix(a,b,s/d))-r;
      if(margin<0)return false;
      if(d-s<=margin)return true;
      // A short tangent step on a tight edge stays inside our safety buffer.
      s+=Math.max(Math.min(12,r/2),margin);
      if(s>=d)return clearance(b,r)>=r;
    }
    return false;
  }
  function route(a,b){
    if(![a.x,a.y,b.x,b.y].every(Number.isFinite)||!walkable(model,a)||!walkable(model,b))return null;
    const r=Math.min(145,clearance(a));
    if(r<5||clearance(b,r)<r)return null;
    if(clearLine(a,b,r))return [a,b];
    const size=cols*rows,cost=new Float64Array(size).fill(Infinity);
    const prev=new Int32Array(size).fill(-1),closed=new Uint8Array(size);
    const nodes=new Array(size),open=[];
    function add(i,p,g,parent){
      if(closed[i]||g>=cost[i])return;
      if(!clearLine(parent<0?a:nodes[parent],p,r))return;
      nodes[i]=p;cost[i]=g;prev[i]=parent;
      const score=g+length(p,b);
      let l=0,u=open.length;
      while(l<u){
        const mid=(l+u)>>1;
        if(open[mid].score>score)l=mid+1;else u=mid;
      }
      open.splice(l,0,{i,score});
    }
    const col=Math.round((a.x-x)/step),row=Math.round((a.y-y)/step);
    for(let j=Math.max(0,row-1);j<=Math.min(row+1,rows-1);j++){
      for(let k=Math.max(0,col-1);k<=Math.min(col+1,cols-1);k++){
        const p={x:x+k*step,y:y+j*step};
        add(j*cols+k,p,length(a,p),-1);
      }
    }
    while(open.length){
      const {i}=open.pop();
      if(closed[i])continue;
      closed[i]=1;
      const p=nodes[i],k=i%cols,j=Math.floor(i/cols);
      if(length(p,b)<step*2&&clearLine(p,b,r)){
        const path=[b];
        for(let t=i;t>=0;t=prev[t])path.push(nodes[t]);
        path.push(a);path.reverse();
        const result=[a];
        for(let t=1;t<path.length;t++){
          if(t+1<path.length&&clearLine(result.at(-1),path[t+1],r))continue;
          result.push(path[t]);
        }
        return result;
      }
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(k+dx<0||k+dx>=cols||j+dy<0||j+dy>=rows)continue;
        const id=i+dy*cols+dx;
        if(closed[id])continue;
        const q=nodes[id]||{x:x+(k+dx)*step,y:y+(j+dy)*step};
        add(id,q,cost[i]+length(p,q),i);
      }
    }
    return null;
  }
  return {route,clearance};
}

// Travel exactly along the verified segments. Turn ahead of each bend and
// preserve the last heading at the destination, even at the ±π seam.
export function journey(points,initial,reduce=false){
  const parts=[];
  let total=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=length(a,b);
    if(!d)continue;
    // Unwrap before blending, including when the first bend crosses ±π.
    const prior=parts.at(-1)?.yaw??initial;
    parts.push({a,b,d,at:total,yaw:prior+turn(prior,Math.atan2(a.x-b.x,a.y-b.y))});
    total+=d;
  }
  const duration=clamp(total/1.65,450,6500);
  let elapsed=0,last;
  return now=>{
    elapsed+=last==null?0:clamp(now-last,0,90);last=now;
    const t=reduce||!total?1:Math.min(elapsed/duration,1);
    const dist=total*t*t*(3-2*t);
    const i=parts.findIndex(p=>p.at+p.d>=dist);
    if(i<0)return {...points.at(-1),az:parts.at(-1)?.yaw??initial,done:true};
    const p=parts[i],u=clamp((dist-p.at)/p.d,0,1);
    const next=parts[i+1],v=clamp(1-(1-u)*p.d/Math.min(p.d,450),0,1);
    const target=p.yaw+(next?turn(p.yaw,next.yaw)*v*v*(3-2*v):0);
    const blend=clamp(t*duration/360,0,1);
    return {...mix(p.a,p.b,u),az:initial+(target-initial)*blend*blend*(3-2*blend),done:t===1};
  };
}

// Use frame-time windows so a single expensive frame cannot oscillate quality.
export function pacing(coarse=false){
  let level=1,frames=0,ms=0,fast=0,last;
  return active=>{
    if(active==null){last=undefined;frames=ms=fast=0;return 0;}
    const dt=active-last;
    last=active;
    if(!Number.isFinite(dt))return 0;
    if(dt<=0||dt>1000)return level;
    ms+=Math.min(75,dt);
    if(++frames===12){
      const average=ms/frames;
      if(average>(coarse?27:30))level=Math.min(3,level+1);
      if(average<19&&level>1){
        if(++fast>=3){level--;fast=0;}
      }else fast=0;
      ms=frames=0;
    }
    return level;
  };
}
export function pixelRatio(w,h,ratio,level){
  const full=Math.min(ratio,Math.sqrt(1900000/(w*h)));
  return level?Math.min(full,Math.sqrt([0,950000,650000,420000][level]/(w*h)),full*[1,1,.85,.7][level]):full;
}
