import {addFeature, ductFrame, outletBox, sprinklerFrame, sprinklerIssue, featurePath, fitBeamToWalls, footprint, gapTypes, obstacleClearances, rebuildRoutes, shiftFootprint} from './model.js';
import {crossing,outline,shape} from './footprints.js';
import {containsPoint} from './curves.js';

export function objectCommand(e,selectedText){
  if(e.defaultPrevented||e.isComposing||e.altKey||e.shiftKey||selectedText||
    e.target.isContentEditable||e.target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]'))return;
  const key=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey)return key.length===1&&({c:'copy',v:'paste',x:'cut',d:'duplicate'})[key];
  if(key==='delete'||key==='backspace')return 'delete';
}

// Search beside the selection first, then beside other copies. All distances
// are wall-local for survey objects and room-local for marked areas.
export function* copyPositions(b,boxes,restore=false){
  if(restore)yield b;
  for(const gap of [100,0]){
    for(const a of [b,...boxes]){
      for(const x of [a.x+a.w+gap,a.x-b.w-gap])yield {...b,x,y:a.y};
      for(const y of [a.y+a.h+gap,a.y-b.h-gap])yield {...b,x:a.x,y};
    }
  }
}
const local={angle:0,start:{x:0,y:0}};
function bounds(f){
  if(gapTypes.has(f.kind))return {x:f.run,y:0,w:f.span,h:0};
  return boxOf(footprint(local,f));
}
function boxOf(points){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};
}
// Keep the preferred spacing first. Then try room edges (including steps
// in the boundary) and obstacle edges in the measuring wall's coordinates.
function* slots(b,boxes,walls,wall,solids){
  yield* copyPositions(b,boxes);
  if(!solids.length)return;
  const t=wall.angle*Math.PI/180,cos=Math.cos(t),sin=Math.sin(t);
  const project=p=>{
    const x=p.x-wall.start.x,y=p.y-wall.start.y;
    return {x:x*cos+y*sin,y:y*cos-x*sin};
  };
  const corners=walls.map(w=>project(w.start));
  const limits=boxOf(corners);
  function axis(key,size){
    const lo=limits[key],hi=lo+limits[size]-b[size];
    const values=new Map();
    function add(v){
      // Perpendicular projections can differ by a fraction of a micron.
      const k=Math.round(v*1e6);
      if(v>=lo-1e-6&&v<=hi+1e-6&&!values.has(k))values.set(k,k===0?0:v);
    }
    add(b[key]);
    for(const p of corners){add(p[key]);add(p[key]-b[size]);}
    for(const a of projected){add(a[key]+a[size]);add(a[key]-b[size]);}
    return [...values.values()].sort((a,c)=>Math.abs(a-b[key])-Math.abs(c-b[key]));
  }
  const projected=solids.map(o=>boxOf(o.points.map(project)));
  const xs=axis('x','w'),ys=axis('y','h');
  // Try all single-axis moves before spending the search budget on pairs.
  for(const x of xs)yield {...b,x};
  for(const y of ys)yield {...b,y};
  for(const x of xs)for(const y of ys)yield {...b,x,y};
}
function overlaps(a,b){
  return ['x','y'].every((axis,i)=>{
    const size=i?'h':'w';
    return Math.abs(a[axis]+a[size]/2-b[axis]-b[size]/2)<Math.max(.001,(a[size]+b[size])/2-.0001);
  });
}

// The reference wall is only a measuring axis. Check the final shape in
// room coordinates, including changes to end cuts when a beam is refitted.
function inRoom(walls,f){
  const path=featurePath(walls[f.wall],f);
  return shape(outline(path));
}
function occupied(a,b){
  if(!a.edges.length||!b.edges.length){
    if(!a.edges.length&&!b.edges.length)return Math.hypot(a.x-b.x,a.y-b.y)<.001;
    return a.edges.length?containsPoint(a.edges,b.points[0]):containsPoint(b.edges,a.points[0]);
  }
  if(a.points.length===2&&b.points.length===2){
    const same=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<.001;
    return a.points.every(p=>b.points.some(q=>same(p,q)));
  }
  return !!crossing(a,b);
}

// A cut is a move. Rebuild against the actual parent and refuse a changed
// joint instead of silently turning a connected branch into a new free pipe.
function restoreRoute(walls,objects,source){
  const restored=rebuildRoutes([...objects,source],walls).at(-1);
  if(restored.outline.some((p,i)=>{
    const q=source.outline[i];
    return !q||Math.hypot(p.x-q.x,p.y-q.y)>.001||Math.abs((p.rise||0)-(q.rise||0))>.001;
  }))throw Error('The connection moved. Undo the change before pasting this section.');
  addFeature(walls,objects,restored);
  return restored;
}

export function pasteFeature(walls,objects,value,uid,restore=false){
  const source=structuredClone(value);
  if(!walls[source.wall]||source.openSide)throw Error('Select a site object first.');
  // First paste after a cut restores a surveyed object. Its measured gaps,
  // height references and overlaps at different levels must survive intact.
  if(restore){
    if(source.uid&&objects.some(f=>f.uid===source.uid))throw Error('This section is already in the room.');
    if(source.route)return restoreRoute(walls,objects,source);
    addFeature(walls,objects,source);
    return source;
  }
  source.uid=uid;
  // Copy one route section as a free section. A branch must never reconnect
  // itself to the old parent during the next route rebuild.
  if(source.route){
    for(const k of ['parent','station','relativeAngle','cornerBend','autoBend','cornerLength','toWall','edgeTape','edgeSides'])delete source.route[k];
  }
  const b=bounds(source),opening=gapTypes.has(source.kind);
  const boxes=objects.filter(o=>o.wall===source.wall&&(opening?gapTypes.has(o.kind):o.kind===source.kind)).map(bounds);
  const solids=opening?[]:objects.filter(f=>!gapTypes.has(f.kind)).map(f=>inRoom(walls,f));
  const seen=new Set();
  for(const box of slots(b,boxes,walls,walls[source.wall],solids)){
    const dx=Math.abs(box.x-b.x)<1e-7?0:box.x-b.x,dy=Math.abs(box.y-b.y)<1e-7?0:box.y-b.y;
    const key=dx+','+dy;
    if(seen.has(key)||opening&&dy||source.fitWall&&dx||overlaps(b,box)||boxes.some(a=>overlaps(a,box)))continue;
    seen.add(key);
    if(seen.size>300)break;
    try{
      let copy=shiftFootprint(source,local,dx,dy);
      if(copy.route)copy=rebuildRoutes([copy],walls)[0];
      copy=fitBeamToWalls(walls,copy);
      delete copy.tapeReading;
      delete copy.clearanceMeasured;
      copy.positionSource='placed on plan';
      for(const fitting of [...copy.sprinklers||[],...copy.outlets||[]])fitting.checked=false;
      addFeature(walls,objects,copy);
      if(!opening){
        const candidate=inRoom(walls,copy);
        if(solids.some(other=>occupied(candidate,other)))continue;
        if(obstacleClearances(walls,objects,copy).fit?.outside)continue;
      }
      if(copy.sprinklers?.some(h=>sprinklerIssue(walls,copy,h)))continue;
      return copy;
    }catch{ /* A candidate may cross a wall or another opening. */ }
  }
  throw Error('No space for this copy. Move the original or choose a smaller size.');
}

// An outlet or sprinkler is a child of the selected run. Only edit the
// child list, so even removing the last fitting leaves the host intact.
export function editFitting(walls,host,field,index,value,slab){
  const outlets=field==='outlets';
  const frame=outlets?ductFrame(walls,host):['Beam','FirePipe'].includes(host.kind)&&sprinklerFrame(walls,host);
  if(!frame)throw Error(outlets?'Select a straight duct.':'Select a straight fire pipe or beam.');
  const items=[...host[field]||[]];
  if(!value){
    if(!items[index])throw Error('Select the fitting again.');
    items.splice(index,1);
    const next={...host,[field]:items};
    if(!items.length)delete next[field];
    return next;
  }
  const start=f=>outlets?outletBox(frame,f).x:f.fromEnd?frame.L-f.station:f.station;
  const width=outlets?value.length:0;
  const positions=[start(value),start(value)+width+100,start(value)-width-100,0,frame.L-width];
  for(const f of items)positions.push(start(f)+(outlets?f.length:100),start(f)-width-(outlets?0:100));
  for(const pos of new Set(positions)){
    if(pos<0||pos+width>frame.L)continue;
    const copy={...value,checked:false,fromEnd:false,[outlets?'offset':'station']:pos};
    const next={...host,[field]:[...items,copy]};
    try{
      addFeature(walls,[],next);
      if(!outlets&&sprinklerIssue(walls,next,copy,slab))continue;
      return next;
    }catch{ /* Keep looking for a free spot along the host. */ }
  }
  throw Error('No room for this fitting on the selected section.');
}
