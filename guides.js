// Cardinal dimensions run through the midpoint of the drawn footprint on each axis.
import {arcExtrema,curvedIntersections} from './curves.js';
const tol=1e-7;
function crossings(a,b,along,across,at){
  const dy=b[across]-a[across];
  if(Math.abs(dy)<tol)return Math.abs(a[across]-at)<tol?[a[along],b[along]]:[];
  const t=(at-a[across])/dy;
  return t>=-tol && t<=1+tol?[a[along]+t*(b[along]-a[along])]:[];
}

export function faceGuides(walls,path){
  if(!path?.points?.length)return [];
  const guides=[];
  for(const horizontal of [true,false]){
    const along=horizontal?'x':'y',across=horizontal?'y':'x';
    const edges=path.edges||[];
    const values=path.points.concat(edges.flatMap(arcExtrema)).map(p=>p[across]);
    const at=path.center?.[across]??(Math.min(...values)+Math.max(...values))/2;
    const cuts=path.center?[path.center[along]-(path.radius||0),path.center[along]+(path.radius||0)]:
      path.points.flatMap((p,i)=>crossings(p,path.points[(i+1)%path.points.length],along,across,at));
    if(edges.some(e=>e.rise)){
      cuts.length=0;
      for(const e of edges){
        if(!e.rise){cuts.push(...crossings(e.start,e.end,along,across,at));continue;}
        const lo=Math.min(e.start[along],e.end[along])-e.length-1;
        const hi=Math.max(e.start[along],e.end[along])+e.length+1;
        const line={start:{[along]:lo,[across]:at},end:{[along]:hi,[across]:at},length:hi-lo};
        cuts.push(...curvedIntersections(line,e).map(p=>p[along]));
      }
    }
    if(!cuts.length)continue;
    for(const sign of [-1,1]){
      const start=sign<0?Math.min(...cuts):Math.max(...cuts);
      const a={[along]:start,[across]:at};
      let nearest=null;
      for(const w of walls){
        // A door lies on its host line. Along that line the relevant limits are its ends.
        if(w===path.openingWall && Math.abs(w.end[across]-w.start[across])>tol)continue;
        let hits;
        if(w.rise){
          const reach=Math.hypot(w.start.x-a.x,w.start.y-a.y)+w.length+1;
          const ray={start:a,end:{...a,[along]:start+sign*reach},length:reach};
          hits=curvedIntersections(ray,w).map(p=>p[along]);
        }else hits=crossings(w.start,w.end,along,across,at);
        for(const hit of hits){
          const gap=(hit-start)*sign;
          if(gap>=-tol && (!nearest||gap<nearest.mm))nearest={mm:Math.max(0,gap),end:{...a,[along]:hit},wall:w.index};
        }
      }
      const side=horizontal?(sign<0?'Left':'Right'):(sign<0?'Top':'Bottom');
      guides.push({side,start:a,...nearest});
    }
  }
  return guides;
}

export const ductClearance=50;
export function ductLevel(f,roomSlab){
  if(f.kind!=='Duct')return '';
  if(!Number.isFinite(f.drop))return 'Sunrooof level pending · measure slab to duct underside';
  const down=f.drop+ductClearance;
  const slab=f.localSlab??roomSlab;
  const floor=Number.isFinite(slab)?slab-down:null;
  const mm=n=>Number(n.toFixed(2))+' mm';
  return 'Sunrooof top · '+mm(down)+' below slab (duct underside + 50 mm)'+(floor==null?'':floor<0?' · check inconsistent floor height':' · '+mm(floor)+' above floor');
}

// One continuous installation plane must clear the lowest measured duct underside.
export function commonDuctPlane(ducts,roomSlab){
  if(!ducts.length)return '';
  if(ducts.some(f=>!Number.isFinite(f.drop)||f.approximate))
    return 'Common Sunrooof level pending · confirm each duct and its underside drop.';
  const localLevels=ducts.map(f=>f.localSlab??roomSlab);
  if(localLevels.every(Number.isFinite)){
    const maxTop=Math.min(...ducts.map((f,i)=>localLevels[i]-f.drop-ductClearance));
    return maxTop<0?'Check duct and slab readings before setting the Sunrooof level.':
      'Common Sunrooof top · '+Number(maxTop.toFixed(2))+' mm above floor · 50 mm below the lowest duct.';
  }
  if(localLevels.some(Number.isFinite))return 'Common Sunrooof level pending · measure all local slab heights from the same floor.';
  return 'Common Sunrooof top · '+Number((Math.max(...ducts.map(f=>f.drop))+ductClearance).toFixed(2))+' mm below slab if the slab is level throughout.';
}
