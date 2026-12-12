import {ductLevel,faceGuides} from './guides.js';
import {arcExtrema,arcFootprintGap,curvedIntersections, radiusFromRise} from './curves.js';
import { DXF_TEMPLATE, MODEL_OWNER } from './dxf-template.js';

export const origin = {x:0, y:0};
export const gapTypes = new Set(['Door', 'Window', 'Opening']);
// Source types remain stable across saved surveys, the planner and CAD layers.
const groups = {
  Structure: {WallFace:'Separate wall face',Column:'Column', Beam:'Beam', Girder:'Girder', Lintel:'Lintel', Partition:'Partition', Wardrobe:'Wardrobe', Lift:'Lift shaft', Stair:'Stair opening'},
  Openings: {Door:'Door', Window:'Window', Opening:'Open passage', SlidingTrack:'Sliding track'},
  Services: {Duct:'AC duct', AC:'AC unit', Grille:'AC grille', Pipe:'Pipe', ACPipe:'AC pipe', PlumbingPipe:'Plumbing pipe', FirePipe:'Fire pipe', WaterPipe:'Water pipe', Conduit:'Conduit', CableTray:'Cable tray', Sprinkler:'Sprinkler', Detector:'Smoke detector', Fan:'Fan point'},
  Ceiling: {Ceiling:'False ceiling / patta', Cove:'Light cove', Trapdoor:'Access hatch', Channel:'Roof channel', Pool:'Pool zone', Other:'Other obstacle'}
};
export const catalogue = Object.fromEntries(Object.entries(groups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([kind,label])=>[kind,{group,label}])));
export const roundKinds = new Set(['Sprinkler','Detector','Fan']);
export const pipeKinds = new Set(['Pipe','WaterPipe','FirePipe','Conduit','ACPipe','PlumbingPipe']);
export function verticalFields(kind) {
  if(kind==='WallFace')return [];
  if (gapTypes.has(kind)) return kind==='Window' ? [['height','Clear height'],['sill','Sill above floor']] : [['height','Clear height']];
  if (['Column','Partition','Wardrobe'].includes(kind)) return [['height','Height above floor']];
  if (['Lift','Stair','Pool'].includes(kind)) return [['depth','Vertical depth']];
  if (pipeKinds.has(kind)) return [['drop','Underside below slab']];
  if (roundKinds.has(kind)) return [['drop','Below slab to fixture']];
  const fields=[['depth','Vertical depth'],['drop','Underside below slab']];
  if(['Ceiling','Cove','Channel'].includes(kind))fields.push(['underside','Measured floor to underside'],['upperLevel','Floor to local slab or shed']);
  if(kind==='Duct')fields.push(['localSlab','Local floor to slab, if different']);
  if(kind==='Beam'||kind==='Girder')fields.push(['underside','Measured floor to underside'],['localSlab','Local floor to slab, if different']);
  return fields;
}
export function featureName(f) { return f.name || catalogue[f.kind]?.label || f.kind; }
export function beamLevel(f,slab){
  if (!['Beam','Girder'].includes(f.kind)||!Number.isFinite(f.localSlab??slab)||!Number.isFinite(f.drop))return null;
  const calculated=(f.localSlab??slab)-f.drop;
  return {calculated,difference:Number.isFinite(f.underside)?f.underside-calculated:null};
}
export function levels(f,slab) {
  const fields=verticalFields(f.kind);
  if(f.drop!=null && !fields.some(([k])=>k==='drop'))fields.push(['drop','Underside below slab']);
  const labels=fields.filter(([k])=>!['underside','upperLevel','localSlab'].includes(k)||f[k]!=null).map(([k,label])=>label+' '+(f[k]==null?'unmeasured':f[k]+' mm'));
  const level=beamLevel(f,slab);
  if(level)labels.push('Calculated floor to underside '+Number(level.calculated.toFixed(2))+' mm');
  if(f.kind==='Duct')labels.push(ductLevel(f,slab));
  return labels.join(' · ');
}
export function sizeText(f) {
  if(f.approximate)return 'Approx. · '+sizeText({...f,approximate:false});
  if(f.kind==='WallFace')return Number(f.span.toFixed(1))+' mm face';
  if(f.freeRun)return Number(Math.hypot(f.outline[1].x-f.outline[0].x,f.outline[1].y-f.outline[0].y).toFixed(1))+' × '+Number(Math.hypot(f.outline[3].x-f.outline[0].x,f.outline[3].y-f.outline[0].y).toFixed(1))+' mm';
  if(f.outline)return f.outline.length+' outline corners';
  if(f.pointOnly)return 'Centre point · diameter unmeasured';
  if (gapTypes.has(f.kind)) return 'Clear width '+f.span+' mm';
  if (roundKinds.has(f.kind)||f.shape==='round') return 'Ø '+f.width+' mm';
  if (pipeKinds.has(f.kind)||f.section==='round') return f.span+' mm run · Ø '+f.width+' mm';
  return f.span+' × '+f.width+' mm';
}
const positive = n => Number.isFinite(n) && n > 0;
export const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
export function along(wall, run, offset=0) {
  const angle = wall.angle * Math.PI / 180;
  const orthogonal=wall.angle%90===0;
  const cos=orthogonal?Math.round(Math.cos(angle)):Math.cos(angle);
  const sin=orthogonal?Math.round(Math.sin(angle)):Math.sin(angle);
  return {
    x: wall.start.x + run*cos - offset*sin,
    y: wall.start.y + run*sin + offset*cos
  };
}
export function closingWall(end) {
  const length=distance(origin,end);
  if(length<1e-6)throw Error('The boundary is already closed.');
  const angle=(Math.atan2(-end.y,-end.x)*180/Math.PI+360)%360;
  const nearest=Math.round(angle/90)*90;
  return {type:'wall',length,angle:Math.abs(angle-nearest)<1e-9?nearest%360:angle,rise:0,derived:true};
}
export function clearanceMm(text){
  const match=String(text).trim().match(/^(\d+(?:\.\d*)?|\.\d+)\s*(mm|cm|m)?$/i);
  if(!match)throw Error('Enter a distance such as 200 mm or 20 cm.');
  return Number(match[1])*({cm:10,m:1000,mm:1}[(match[2]||'mm').toLowerCase()]);
}
export function wallsFor(steps) {
  let start = origin;
  return steps.map((step,index) => {
    if(step.derived)step=closingWall(start);
    if (!positive(step.length) || !Number.isFinite(step.angle) || !Number.isFinite(step.rise))
      throw Error('Enter a positive length and a valid direction.');
    if (Math.abs(step.rise) > step.length/2) throw Error('This tool supports arcs up to a semicircle.');
    const wall = {...step,start,index};
    wall.end = along(wall, wall.length);
    start = wall.end;
    return wall;
  });
}
// Shared end points are allowed for adjacent segments, including the closing seam.
export function checkStraightBoundary(walls) {
  const tol=1e-6;
  const touches=(w,p)=>{
    const dx=w.end.x-w.start.x, dy=w.end.y-w.start.y;
    const x=p.x-w.start.x, y=p.y-w.start.y;
    const run=(dx*x+dy*y)/w.length;
    return Math.abs(dx*y-dy*x)<=tol*w.length && run>=-tol && run<=w.length+tol;
  };
  const side=(w,p)=>Math.sign((w.end.x-w.start.x)*(p.y-w.start.y)-(w.end.y-w.start.y)*(p.x-w.start.x));
  for(let i=0;i<walls.length;i++){
    const a=walls[i];

    for(let j=i+1;j<walls.length;j++){
      const b=walls[j];

      const ends=[a.start,a.end,b.start,b.end];
      const shared=j===i+1 ? a.end :
        i===0 && j===walls.length-1 && distance(a.start,b.end)<=tol ? a.start : null;
      if(a.rise || b.rise){
        const hits=curvedIntersections(a,b);
        const closing=i===0&&j===walls.length-1&&distance(a.start,b.end)<=tol;
        if(hits.some(p=>!(shared&&distance(p,shared)<=tol) && !(closing&&distance(p,a.start)<=tol)))
          throw Error('W'+(i+1)+' and W'+(j+1)+' cross or overlap at a curve.');
        continue;
      }
      const touch=ends.some((p,k)=>(!shared || distance(p,shared)>tol) && touches(k<2?b:a,p));
      const crossing=!shared && side(a,b.start)*side(a,b.end)<0 && side(b,a.start)*side(b,a.end)<0;
      if(touch || crossing)throw Error('W'+(i+1)+' and W'+(j+1)+' cross or overlap. Check the wall directions and lengths.');
    }
  }
}

export const outlineKinds=['Duct','Beam','Girder','Column','Ceiling','Cove','Pool','Other','Grille','Channel','FirePipe','WaterPipe','Pipe','ACPipe','PlumbingPipe','Conduit','SlidingTrack','CableTray','Partition'];
export function outlineBounds(points){
  if(!Array.isArray(points)||points.length<3||points.length>500||points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))
    throw Error('Enter both measured offsets for at least three corners.');
  const edges=points.map((start,i)=>{
    const end=points[(i+1)%points.length],length=distance(start,end);
    if(length<1e-6)throw Error('Each edge needs two distinct points. The last point closes automatically.');
    const rise=start.rise??0;
    if(!Number.isFinite(rise)||Math.abs(rise)>length/2)throw Error('Curve midpoint offset must be at most half the edge length.');
    return {start,end,length,rise};
  });
  checkStraightBoundary(edges);
  const area=edges.reduce((sum,e)=>sum+e.start.x*e.end.y-e.start.y*e.end.x,0);
  if(Math.abs(area)<1e-6)throw Error('The outline needs an enclosed area.');
  const extents=points.concat(edges.flatMap(arcExtrema));
  const xx=extents.map(p=>p.x),yy=extents.map(p=>p.y);
  return {run:Math.min(...xx),span:Math.max(...xx)-Math.min(...xx),width:Math.max(...yy)-Math.min(...yy)};
}
export function addFeature(walls, existing, f) {
  const wall = walls[f.wall];
  if(f.kind==='WallFace'){
    if(!wall||!Array.isArray(f.ends)||f.ends.length!==2||!f.ends.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y))||!(distance(...f.ends)>0)||Math.abs(f.span-distance(...f.ends))>1e-6||!Number.isFinite(f.span))throw Error('Enter two distinct wall-face endpoints.');
    return f;
  }
  if(f.freeRun && f.outline?.length!==4)throw Error('A two-end run needs four footprint corners.');
  if(f.outline){
    if(!wall || !outlineKinds.includes(f.kind))throw Error('Choose a reference edge and a supported outline type.');
    outlineBounds(f.outline);
  }
  if (!wall || (wall.rise && !f.outline)) throw Error('Select a straight reference wall.');
  const point=f.pointOnly===true;
  if(point && (!roundKinds.has(f.kind)||f.width!==0||f.span!==0||f.outline))throw Error('Invalid centre point.');
  if (!f.outline && ((!point&&!positive(f.span)) || !Number.isFinite(f.run) || f.run<0 || f.run>wall.length+1e-7 || ((!f.rotation || gapTypes.has(f.kind)) && f.run+f.span>wall.length + 1e-7)))
    throw Error('Start and end must both fit the selected wall.');
  if (gapTypes.has(f.kind)) {
    if (existing.some(g=>gapTypes.has(g.kind) && g.wall===f.wall && f.run<g.run+g.span && g.run<f.run+f.span))
      throw Error('This opening overlaps another opening.');
  } else if ((!point&&!positive(f.width)) || !Number.isFinite(f.gap) || f.gap<0 || ![1,-1].includes(f.side))
    throw Error('Enter the footprint width and distance from the wall.');
  if(f.rotation!=null && (!Number.isFinite(f.rotation)||Math.abs(f.rotation)>180)) throw Error('Enter an angle between -180 and 180 degrees.');
  if (!Object.hasOwn(catalogue,f.kind)) throw Error('Choose a site object.');
  for (const [key,label] of verticalFields(f.kind)) {
    if (f[key]!=null && (!Number.isFinite(f[key]) || f[key]<0 || (['depth','height'].includes(key) && f[key]===0)))
      throw Error('Check '+label.toLowerCase()+'.');
  }
  if (f.drop!=null && f.depth!=null && f.depth>f.drop) throw Error('The vertical depth exceeds the underside drop. Check both slab measurements.');
  if (f.drop!=null && !(Number.isFinite(f.drop)&&f.drop>=0)) throw Error('Check the drop below slab.');
  return f;
}
export function repeatFeature(walls,existing,original,gaps,across){
  if(!original || original.outline || original.rotation || !Array.isArray(gaps)||!gaps.length||
     gaps.some(g=>!Number.isFinite(g)||g<0))throw Error('Enter a clear gap for each additional parallel object.');
  if(across && gapTypes.has(original.kind))throw Error('Repeat openings along their wall.');
  const copies=[];
  let previous=original;
  for(const gap of gaps){
    const copy={...original};
    if(across)copy.gap=previous.gap+original.width+gap;
    else {
      copy.run=previous.run+original.span+gap;
      copy.fitWall=false;
      if(gapTypes.has(copy.kind)){
        copy.anchorEnd='start';copy.anchorDistance=copy.run;
      }
    }
    // Retain uncertainty in the first position even when every spacing was measured.
    if(across && !original.clearanceMeasured && original.positionSource!=='measured offsets')
      copy.positionSource='placed on plan';
    addFeature(walls,[...existing,...copies],copy);
    copies.push(copy);previous=copy;
  }
  return copies;
}
export function footprint(w,f) {
  if(f.kind==='WallFace')return f.ends.map(p=>along(w,p.x,p.y));
  if(f.outline)return f.outline.map(p=>along(w,p.x,p.y));
  const rotation=(f.rotation||0)*Math.PI/180;
  return [[0,0],[f.span,0],[f.span,f.width],[0,f.width]].map(([x,y])=>{
    const run=f.run+x*Math.cos(rotation)-y*Math.sin(rotation);
    const offset=f.gap+x*Math.sin(rotation)+y*Math.cos(rotation);
    return along(w,run,offset*f.side);
  });
}
export function outlineEdges(points,f){
  return points.map((start,i)=>{
    const end=points[(i+1)%points.length];
    return {start,end,length:distance(start,end),rise:f.outline[i].rise||0};
  });
}
export function obstacleClearances(walls,objects,f,original=f){
  const w=walls[f.wall];
  const opening=gapTypes.has(f.kind);
  const points=opening?[along(w,f.run),along(w,f.run+f.span)]:footprint(w,f);
  const profile={points};
  if(opening)profile.openingWall=w;
  if(f.outline)profile.edges=outlineEdges(points,f);
  if(roundKinds.has(f.kind)||f.shape==='round'){
    profile.center={x:(points[0].x+points[2].x)/2,y:(points[0].y+points[2].y)/2};
    profile.radius=f.width/2;
  }
  const extraFaces=objects.filter(o=>o.kind==='WallFace'&&o!==original).map(o=>{
    const [start,end]=footprint(walls[o.wall],o);
    return {start,end,length:distance(start,end)};
  });
  return {profile,gaps:faceGuides([...walls,...extraFaces],profile)};
}
export function referenceText(f) {
  const wall='W'+(f.wall+1);
  if(f.kind==='WallFace')return wall+' · endpoints '+f.ends.map(p=>p.x+', '+p.y).join(' to ');
  if(f.outline)return wall+' start · along / across offsets in mm: '+f.outline.map(p=>p.x+'/'+p.y+(p.rise?' (curve '+p.rise+')':'')).join(', ');
  const run=Number(f.run.toFixed(3));
  if(gapTypes.has(f.kind))return wall+' · start gap '+run+' mm';
  const side=f.side===1?'right':'left';
  const angle=f.rotation?' · rotation '+f.rotation+'°':'';
  return wall+' · start '+run+' mm · offset '+Number(f.gap.toFixed(3))+' mm '+side+' of wall direction'+angle;
}
export function geometry(steps, features, slab) {
  const walls=wallsFor(steps), paths=[], notes=[];
  for (const w of walls) {
    let cursor=0;
    const openings=features.filter(f=>f.wall===w.index && gapTypes.has(f.kind)).sort((a,b)=>a.run-b.run);
    for (const f of openings) {
      if (f.run>cursor) paths.push({layer:'Wall',points:[along(w,cursor),along(w,f.run)]});
      notes.push({p:along(w,f.run+f.span/2),feature:f,text:featureName(f)+' · '+sizeText(f)+' · W'+(w.index+1)+' start gap '+Number(f.run.toFixed(3))+' mm, end gap '+Number((w.length-f.run-f.span).toFixed(3))+' mm · '+levels(f)});
      cursor=f.run+f.span;
    }
    if (cursor<w.length) paths.push({layer:'Wall',points:[along(w,cursor),w.end],bulge:2*w.rise/w.length});
    notes.push({p:along(w,w.length/2,w.rise),text:'W'+(w.index+1)+(w.approximate?' ≈ ':' · ')+Number(w.length.toFixed(2))+(w.derived?' calculated':'')+(w.rise?' chord, rise '+Number(w.rise.toFixed(2))+', R '+Number(radiusFromRise(w.length,w.rise).toFixed(2))+(w.curveMethod==='radius'?' measured':' calculated'):'')+' mm'});
  }
  for (const f of features.filter(f=>!gapTypes.has(f.kind))) {
    const w=walls[f.wall], points=footprint(w,f);
    const opposite=points[2]||points[1];
    const center={x:(points[0].x+opposite.x)/2,y:(points[0].y+opposite.y)/2};
    const path={layer:f.kind,points,closed:f.kind!=='WallFace',feature:f,...((roundKinds.has(f.kind)||f.shape==='round')?{center,radius:f.width/2}:{})};
    if(f.outline?.some(p=>p.rise)){
      const edges=outlineEdges(points,f);
      path.bulges=edges.map(e=>2*e.rise/e.length);
      path.extrema=edges.flatMap(arcExtrema);
    }
    paths.push(path);
    for(const arc of walls.filter(w=>w.rise)){
      if(path.bulges||f.kind==='WallFace')continue;
      const mm=arcFootprintGap(arc,path);
      if(!path.nearestCurve || mm<path.nearestCurve.mm)path.nearestCurve={wall:arc.index,mm};
    }
    const gapText=path.nearestCurve?' · calculated gap to curved W'+(path.nearestCurve.wall+1)+' '+Number(path.nearestCurve.mm.toFixed(2))+' mm':'';

    notes.push({p:center,feature:f,gapText,text:featureName(f)+' · '+sizeText(f)+' · '+referenceText(f)+' · '+levels(f,slab)+gapText});
  }
  return {walls,paths,notes};
}
export function checkDistance(walls,check){
  const points=[origin,...walls.map(w=>w.end)];
  if(![check?.from,check?.to].every(i=>Number.isInteger(i)&&i>=0&&i<points.length) || check.from===check.to ||
      !(Number.isFinite(check.mm)&&check.mm>0))throw Error('Choose two different corners and enter the measured distance.');
  const calculated=distance(points[check.from],points[check.to]);
  const difference=Number((check.mm-calculated).toFixed(2));
  const text='C'+(check.from+1)+'–C'+(check.to+1)+' · measured '+check.mm+' mm · drawing '+Number(calculated.toFixed(2))+' mm · difference '+difference+' mm';
  return {calculated,difference,text};
}
export function rectangularInput(steps,features) {
  const walls=wallsFor(steps);
  if (walls.length!==4 || distance(walls[3].end,origin)>1e-6 || walls.some(w=>w.rise || w.angle%90!==0)) return null;
  if (walls.some((w,i)=>(w.angle-walls[(i+1)%4].angle)%180===0)) return null;
  const xs=walls.map(w=>w.start.x), ys=walls.map(w=>w.start.y);
  const x=Math.min(...xs), y=Math.min(...ys);
  const obstacles=features.filter(f=>!gapTypes.has(f.kind)).map(f=>{
    const points=footprint(walls[f.wall],f);
    if(f.outline?.some(p=>p.rise))points.push(...outlineEdges(points,f).flatMap(arcExtrema));
    const xx=points.map(p=>p.x), yy=points.map(p=>p.y);
    return {kind:f.kind,x:Math.min(...xx)-x,y:Math.min(...yy)-y,w:Math.max(...xx)-Math.min(...xx),h:Math.max(...yy)-Math.min(...yy)};
  });
  return {x,y,room:{L:Math.max(...xs)-x,W:Math.max(...ys)-y},obstacles};
}
export function exportDxf(scene) {
  const tag=(k,v)=>k+'\n'+v+'\n';
  let handle=0x3000;
  const base=(kind,layer,owner)=>tag(0,kind)+tag(5,(handle++).toString(16))+tag(330,owner)+tag(100,'AcDbEntity')+tag(8,layer);
  const layers=[...new Set([...scene.paths.map(p=>p.layer),'FieldNotes'])];
  const tableEntry=name=>tag(0,'LAYER')+tag(5,(handle++).toString(16))+tag(330,'1')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbLayerTableRecord')+tag(2,'Field_'+name)+tag(70,0)+tag(62,7)+tag(6,'Continuous');
  const tableStart=DXF_TEMPLATE.indexOf('  0\nTABLE\n  2\nLAYER\n');
  const tableEnd=DXF_TEMPLATE.indexOf('  0\nENDTAB\n',tableStart);
  const table=DXF_TEMPLATE.slice(tableStart,tableEnd).replace(/ 70\n(\d+)\n/,(_,n)=>tag(70,Number(n)+layers.length))+layers.map(tableEntry).join('');
  const paths=scene.paths.map(p=>p.feature?.pointOnly ? base('POINT','Field_'+p.layer,MODEL_OWNER)+tag(100,'AcDbPoint')+tag(10,p.center.x)+tag(20,-p.center.y)+tag(30,0) : p.center ? base('CIRCLE','Field_'+p.layer,MODEL_OWNER)+tag(100,'AcDbCircle')+tag(10,p.center.x)+tag(20,-p.center.y)+tag(30,0)+tag(40,p.radius) : base('LWPOLYLINE','Field_'+p.layer,MODEL_OWNER)+tag(100,'AcDbPolyline')+tag(90,p.points.length)+tag(70,p.closed?1:0)+p.points.map((pt,i)=>tag(10,pt.x)+tag(20,-pt.y)+(p.bulges?.[i]?tag(42,p.bulges[i]):i===0&&p.bulge?tag(42,p.bulge):'')).join('')).join('');
  const notes=scene.notes.map(n=>base('TEXT','Field_FieldNotes',MODEL_OWNER)+tag(100,'AcDbText')+tag(10,n.p.x)+tag(20,-n.p.y)+tag(30,0)+tag(40,45)+tag(1,n.text.replace(/×/g,'x').replace(/·/g,'-'))+tag(100,'AcDbText')).join('');
  return (DXF_TEMPLATE.slice(0,tableStart)+table+DXF_TEMPLATE.slice(tableEnd)).replace('  2\nENTITIES\n',()=>'  2\nENTITIES\n'+paths+notes).replace(/(\$HANDSEED\n\s*5\n)[^\n]+/,(_,k)=>k+handle.toString(16));
}
