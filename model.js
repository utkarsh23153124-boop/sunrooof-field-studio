import {ductLevel,faceGuides} from './guides.js';
import {containsPoint,boundaryFit,arcExtrema,arcFootprintGap,curvedIntersections, radiusFromRise} from './curves.js';
import {openingKinds} from './openings.js';
import { writeCad } from './cad.js';

// A ceiling or shed reading cannot substitute for a structural slab in drop calculations.
export const heightReferences=Object.freeze({slab:'Slab',ceiling:'False ceiling',shed:'Tin shed'});
export function roomHeight(details){
  if(Number.isFinite(details?.slab)&&details.slab>0)return {ref:'slab',mm:details.slab};
  const h=details?.overhead;
  return h&&['ceiling','shed'].includes(h.ref)&&Number.isFinite(h.mm)&&h.mm>0?h:null;
}
export function measuredHeight(ref,mm){
  if(!Object.hasOwn(heightReferences,ref)||!Number.isFinite(mm)||mm<=0)
    throw Error('Choose what you measured to and enter a room height above zero.');
  return ref==='slab'?{slab:mm,overhead:null}:{slab:null,overhead:{ref,mm}};
}
export const origin = {x:0, y:0};
export const gapTypes=openingKinds;
// Source types remain stable across saved surveys, the planner and CAD layers.
const groups = {
  Structure: {WallFace:'Separate wall face',Column:'Column', Beam:'Beam', SunkenSlab:'Sunken slab', Girder:'Girder', Lintel:'Lintel', Partition:'Partition', Wardrobe:'Wardrobe', Lift:'Lift shaft', Stair:'Stair opening'},
  Openings: {Door:'Door', Window:'Window', WallCutout:'Wall cutout', Opening:'Open passage', SlidingTrack:'Sliding track'},
  Services: {Duct:'AC duct', AC:'AC unit', Grille:'AC grille', Pipe:'Pipe', ACPipe:'AC pipe', PlumbingPipe:'Plumbing pipe', FirePipe:'Fire pipe', WaterPipe:'Water pipe', Conduit:'Conduit', CableTray:'Cable tray', Sprinkler:'Sprinkler', Detector:'Smoke detector', Fan:'Fan point'},
  Ceiling: {Ceiling:'False ceiling / patta', Cove:'Light cove', Trapdoor:'Access hatch', Channel:'Roof channel', Pool:'Pool zone', Other:'Other obstacle'}
};
export const catalogue = Object.fromEntries(Object.entries(groups).flatMap(([group, entries]) =>
  Object.entries(entries).map(([kind,label])=>[kind,{group,label}])));
export const roundKinds = new Set(['Sprinkler','Detector','Fan']);
export const pipeKinds = new Set(['Pipe','WaterPipe','FirePipe','Conduit','ACPipe','PlumbingPipe']);
// Keep CAD/elevation dimensions available without turning them into panel checks.
export const planOnlyKinds=new Set([...gapTypes,'Stair','Lift','Pool']);
export const fullHeightKinds=new Set(['Column','Wardrobe','Partition']);
export const flushKinds=new Set(['AC','Grille','Ceiling','Trapdoor','Detector','Sprinkler']);
export const routeKinds=new Set(['Duct',...pipeKinds,'CableTray','Cove','Channel']);
export function optionalLevel(kind,key){
  if(gapTypes.has(kind))return false;
  return planOnlyKinds.has(kind)||['depth','upperLevel','localSlab','underside'].includes(key);
}
// Only an explicit link follows the room. A matching tape value is independent.
// Changing the reference surface invalidates a flush reading, even if the number matches.
export function syncRoomLevel(f,details){
  if(f.roomLevel==null)return f;
  const h=roomHeight(details);
  if(fullHeightKinds.has(f.kind)&&f.roomLevel==='full'){
    f.height=f.localSlab??h?.mm??null;
  }else if(flushKinds.has(f.kind)&&Object.hasOwn(heightReferences,f.roomLevel)){
    f.drop=null;
    f.heightReading=h&&h.ref===f.roomLevel?{from:'floor',mm:h.mm}:null;
    if(!f.heightReading)delete f.roomLevel;
  }else throw Error('Invalid room height link.');
  return f;
}
export function verticalFields(kind) {
  if(kind==='SunkenSlab')return [['drop','Sunken slab drop']];
  if(kind==='WallFace')return [];
  if(kind==='WallCutout')return [['height','Cutout height'],['topDrop','Slab to top of cutout']];
  if (gapTypes.has(kind)) return kind==='Window' ? [['height','Clear height'],['sill','Sill above floor']] : [['height','Clear height']];
  if (['Column','Partition','Wardrobe'].includes(kind)) return [['height','Height above floor']];
  if (['Lift','Stair','Pool'].includes(kind)) return [['depth','Vertical depth']];
  if (kind==='AC'||pipeKinds.has(kind)) return [['drop','Underside below slab']];
  if (roundKinds.has(kind)) return [['drop','Below slab to fixture']];
  const fields=[['depth','Vertical depth'],['drop',kind==='Beam'?'Beam drop':'Underside below slab']];
  if(['Ceiling','Cove','Channel'].includes(kind))fields.push(['underside','Measured floor to underside'],['upperLevel','Floor to local slab or shed']);
  if(kind==='Duct')fields.push(['localSlab','Local floor to slab, if different']);
  if(kind==='Beam'||kind==='Girder')fields.push(['underside','Measured floor to underside'],['localSlab','Local floor to slab, if different']);
  return fields;
}
export function featureName(f) { return f.name || (f.kind==='Sprinkler'&&f.sprinklers?.length?headNames[f.sprinklers[0].type]+' sprinkler':null) || catalogue[f.kind]?.label || f.kind; }
export function beamLevel(f,slab){
  if (!['Beam','Girder'].includes(f.kind)||!Number.isFinite(f.localSlab??slab)||!Number.isFinite(f.drop))return null;
  const calculated=(f.localSlab??slab)-f.drop;
  return {calculated,difference:Number.isFinite(f.underside)?f.underside-calculated:null};
}
// Keep the tape reading as the source of truth. The AC body can extend into a
// ceiling recess, so the difference in levels is a slab drop, never body depth.
export function acDrop(f,slab,objects=[]){
  if(f.kind!=='AC')return null;
  const base=f.localSlab??f.upperLevel??slab;
  const bottom=bottomHeight(f,slab,objects);
  if(!Number.isFinite(base)||!Number.isFinite(bottom)||bottom<=0||bottom>base+1e-6)return null;
  return Math.max(0,base-bottom);
}
export function levels(f,slab,objects=[]) {
  if(f.kind==='WallCutout'){
    const lines=verticalFields(f.kind).map(([k,label])=>label+' '+(f[k]==null?'pending':f[k]+' mm'));
    if([slab,f.height,f.topDrop].every(Number.isFinite))
      lines.push('Floor to bottom '+Number((slab-f.height-f.topDrop).toFixed(3))+' mm');
    return lines.join(' · ');
  }
  const fields=verticalFields(f.kind);
  if(f.drop!=null && !fields.some(([k])=>k==='drop'))fields.push(['drop','Underside below slab']);
  const overhead=fields.some(([key])=>key==='drop');
  const labels=fields.filter(([k])=>{
    if(k==='drop'&&f.heightReading)return false;
    if(k==='underside'&&f.heightReading?.from==='floor'&&f.underside===f.heightReading.mm)return false;
    if(f[k]!=null)return true;
    if(planOnlyKinds.has(f.kind))return false;
    if(k==='depth'&&overhead||k==='drop'&&f.underside!=null)return false;
    return !['underside','upperLevel','localSlab'].includes(k);
  }).map(([k,label])=>label+' '+(f[k]==null?'unmeasured':f[k]+' mm'));
  if(f.heightReading){
    labels.push((f.kind==='Beam'&&f.heightReading.from==='slab'?'Beam drop ':'')+readingLabel(f,slab,objects));
  }
  if(overhead&&f.drop==null&&f.heightReading?.from!=='slab'){
    const base=f.localSlab??f.upperLevel??slab,bottom=bottomHeight(f,slab,objects);
    if(bottom>0&&base>=bottom)labels.push('Calculated drop below slab '+Number((base-bottom).toFixed(3))+' mm');
    else if(bottom>0&&base==null)labels.push('Set floor to slab for drop');
  }
  const level=beamLevel(f,slab);
  if(level)labels.push('Calculated floor to underside '+Number(level.calculated.toFixed(2))+' mm');
  if(f.kind==='Duct')labels.push(ductLevel(resolvedDuct(f,slab,objects),slab));
  return labels.join(' · ');
}
// A and B are on the same visible side. Offset perpendicular to AB by
// the outside diameter, then intersect the far side with each tapped face.
export function pipeByEdge(walls,host,a,b,diameter,side,faces=[]){
  const length=distance(a,b);
  if(!(length>=1&&Number.isFinite(length)&&positive(diameter)&&[1,-1].includes(side)))
    throw Error('Choose two different ends and enter the outside diameter.');
  const nx=-(b.y-a.y)/length,ny=(b.x-a.x)/length;
  function opposite(p,w){
    const shift=diameter*side;
    if(!w)return {x:p.x+nx*shift,y:p.y+ny*shift};
    const dx=w.end.x-w.start.x,dy=w.end.y-w.start.y,divisor=nx*dx+ny*dy;
    if(w.rise||Math.abs(divisor)<1e-7||distance(closestFacePoint(w,p),p)>1e-5)
      throw Error('Choose a straight wall across the pipe.');
    const q={x:p.x+dx*shift/divisor,y:p.y+dy*shift/divisor};
    if(distance(closestFacePoint(w,q),q)>1e-5)throw Error('Pipe goes past the corner. Flip the side or adjust the gap.');
    return q;
  }
  const d=opposite(a,faces[0]),c=opposite(b,faces[1]);
  if((c.x-d.x)*(b.x-a.x)+(c.y-d.y)*(b.y-a.y)<=0)throw Error('The pipe is too wide at this corner.');
  const points=[a,b,c,d];
  if(boundaryFit(walls,{points}).outside>1e-5)throw Error('Pipe is outside the room. Flip the side or move an end.');
  const t=host.angle*Math.PI/180,cos=Math.cos(t),sin=Math.sin(t);
  const outline=points.map(p=>{
    const x=p.x-host.start.x,y=p.y-host.start.y;
    return {x:x*cos+y*sin,y:y*cos-x*sin};
  });
  return {edgePipe:true,wall:host.index,outline,...outlineBounds(outline),gap:0,side:1};
}
export function edgePipeSize(f){
  const [a,b,c,d]=f.outline,edge=distance(a,b);
  const offset=p=>((p.y-a.y)*(b.x-a.x)-(p.x-a.x)*(b.y-a.y))/edge;
  const across=offset(d);
  if(!Number.isFinite(across)||Math.abs(across)<1e-7||Math.abs(offset(c)-across)>1e-5)
    throw Error('Check the two sides of the pipe.');
  return {diameter:Math.abs(across),side:Math.sign(across),length:(edge+distance(c,d))/2,edge};
}

export function sizeText(f) {
  if(f.mitres?.some(Boolean)){
    const mm=n=>Number(n.toFixed(2))+' mm';
    const [a,b]=f.mitres;
    return mm(f.span)+' centre × '+mm(f.width)+' · edges '+mm(f.span+a-b)+' / '+mm(f.span-a+b);
  }
  if(f.stairs){
    const {count,rise,direction}=f.stairs;
    const going=(['across','return'].includes(direction)?f.width:f.span)/count;
    return f.span+' × '+f.width+' mm · '+count+' treads · going '+Number(going.toFixed(2))+' mm · rise '+rise+' mm';
  }
  if(f.approximate)return 'Approx. · '+sizeText({...f,approximate:false});
  if(f.route){
    const r=f.route;
    const label=r.turn?(r.autoBend?'Auto bend · estimated 90°':'90° bend · inside radius '+Number(r.radius.toFixed(3))+' mm'):
      Number(routeTapeLength(r).toFixed(3))+' mm '+(r.edgeSides?edgeLabel(r.edgeSides).toLowerCase():r.cornerLength!=null?'to corner / end':'run');
    return label+' × '+Number(r.width.toFixed(3))+(r.endWidth?' to '+r.endWidth:'')+' mm'+(r.unknownBend?' · bend approximate':'');
  }
  if(f.kind==='WallFace')return Number(f.span.toFixed(1))+' mm face';
  if(f.edgePipe){
    const {diameter,length}=edgePipeSize(f);
    return 'Ø '+Number(diameter.toFixed(2))+' mm · run '+Number(length.toFixed(2))+' mm';
  }
  if(f.freeRun)return Number(Math.hypot(f.outline[1].x-f.outline[0].x,f.outline[1].y-f.outline[0].y).toFixed(1))+' × '+Number(Math.hypot(f.outline[3].x-f.outline[0].x,f.outline[3].y-f.outline[0].y).toFixed(1))+' mm';
  if(f.outline)return f.outline.length+' outline corners'+(pipeKinds.has(f.kind)&&positive(f.pipeDiameter)?' · Ø '+f.pipeDiameter+' mm':'');
  if(f.kind==='Sprinkler'&&f.sprinklers?.length)return 'Sprinkler centre';
  if(f.pointOnly)return 'Centre point · diameter unmeasured';
  if(f.kind==='WallCutout')return 'Length along wall '+f.span+' mm';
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
// Only a deliberate sketch stroke can be stretched to line up with the
// first corner. A measured length, even if close, is never rounded to fit.
export function sketchWall(previous,angle,length,tolerance=0){
  if(!positive(length)||!Number.isFinite(angle))throw Error('Draw a longer wall.');
  const start=wallsFor(previous).at(-1)?.end??origin;
  const step={type:'wall',length:Math.max(1,Math.round(length)),angle,rise:0,approximate:true,sketched:true};
  if(previous.length>=2&&angle%90===0&&tolerance>0){
    const toFirst=[-start.x,-start.y,start.x,start.y][angle/90];
    if(toFirst>0&&Math.abs(toFirst-length)<=tolerance){
      step.length=toFirst;step.alignFirst=true;
    }
  }
  checkStraightBoundary(wallsFor([...previous,step]));
  return step.alignFirst?followSketchAlignment([...previous,step]).at(-1):step;
}
export function followSketchAlignment(steps){
  let start=origin;
  const uncertain=[];
  return steps.map((wall,i)=>{
    if(wall.derived)wall=closingWall(start);
    if(wall.alignFirst&&wall.sketched&&wall.angle%90===0){
      const length=[-start.x,-start.y,start.x,start.y][wall.angle/90];
      if(!(length>0))throw Error('Check the direction of W'+(i+1)+' before resizing.');
      wall={...wall,length,approximate:uncertain.some(w=>Math.abs((w.angle-wall.angle)%180)!==90)};
    }
    if(wall.approximate)uncertain.push(wall);
    start=along({start,angle:wall.angle},wall.length);
    return wall;
  });
}
// A diagonal sweep defines the visible footprint. Pick a straight reference
// face whose projection can hold the whole footprint, even in a stepped room.
export function sketchFootprint(walls,objects,kind,a,b,tolerance=0){
  const opening=gapTypes.has(kind),circle=roundKinds.has(kind);
  const options=[];
  for(const w of walls){
    if(w.rise)continue;
    const t=w.angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
    const local=p=>[(p.x-w.start.x)*c+(p.y-w.start.y)*s,(p.y-w.start.y)*c-(p.x-w.start.x)*s];
    const [x,y]=local(a),[u,v]=local(b);
    const fit=z=>Math.abs(z)<tolerance?0:Math.abs(z-w.length)<tolerance?w.length:Math.min(w.length,Math.max(0,z));
    if(Math.min(x,u)<-tolerance-1e-6||Math.max(x,u)>w.length+tolerance+1e-6)continue;
    const left=fit(Math.min(x,u)),right=fit(Math.max(x,u));
    const f={type:'feature',kind,wall:w.index,run:left,span:right-left,sketched:true,approximate:true,positionSource:'placed on plan'};
    if(!opening){
      const side=y+v<0?-1:1,near=Math.min(y*side,v*side),far=Math.max(y*side,v*side);
      if(near< -tolerance-1e-6)continue;
      f.gap=near<=tolerance?0:near;f.width=far-f.gap;f.side=side;
      if(circle)f.span=f.width=Math.min(f.span,f.width);
      if(!(f.width>0))continue;
    }
    if(f.span>0)options.push({f,score:Math.abs(y)+Math.abs(v)});
  }
  options.sort((a,b)=>a.score-b.score);
  if(!options.length)throw Error(opening?'Swipe along the opening on its wall.':'Drag from one corner to the opposite corner.');
  return addFeature(walls,objects,options[0].f);
}
// A raw swipe has no tape readings. Retain its relative position as the
// reference wall is measured. Never stretch a typed dimension or a route.
export function resizeSketch(f,before,after){
  if(!f.sketched||!f.approximate||f.positionSource!=='placed on plan'||f.outline||f.tapeReading||f.anchorEnd||f.rotation||f.clearanceMeasured)return f;
  const i=f.wall,ratio=after[i].length/before[i].length;
  const next={...f,run:f.run*ratio,span:f.span*ratio};
  if(!gapTypes.has(f.kind)){
    const rectangular=walls=>walls.length===4&&walls.every((w,j)=>!w.rise&&w.angle%90===0&&
      Math.abs(w.angle-walls[(j+1)%4].angle)%180===90)&&distance(walls[3].end,origin)<1e-5;
    const j=(i+1)%4;
    const across=rectangular(before)&&rectangular(after)?after[j].length/before[j].length:1;
    next.gap=f.gap*across;next.width=f.width*across;
    if(roundKinds.has(f.kind))next.span=next.width=Math.min(next.span,next.width);
  }
  return next;
}
// Conversion happens at the survey UI boundary. Geometry and room files use mm.
export const units={mm:1,cm:10,m:1000,in:25.4,ft:304.8,'ft-in':304.8};
const quantity=String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d*)?|\.\d+)`;
const feetInches=new RegExp('^('+quantity+')\\s*(?:feet|foot|ft|\')\\s*(?:-\\s*)?('+quantity+')\\s*(?:inches|inch|in|")?$','i');
const single=new RegExp('^('+quantity+')\\s*(mm|cm|m|inches|inch|in|"|feet|foot|ft|\')?$','i');
function amount(s){
  if(!s.includes('/'))return Number(s);
  const [whole,fraction]=s.split(/\s+/);
  const [n,d]=(fraction??whole).split('/').map(Number);
  return (fraction?Number(whole):0)+n/d;
}
export function parseLength(input,unit='mm'){
  let s=String(input).trim().toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406))
    .replace(/मिमी|मिली\s*मीटर/g,'mm').replace(/सेंटी\s*मीटर|सेमी/g,'cm').replace(/मीटर/g,'m')
    .replace(/फीट|फ़ीट|फुट/g,'ft').replace(/इंच/g,'in').replace(/[′’]/g,"'").replace(/[″”]/g,'"').replace(/−/g,'-');
  const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
  s=s.replace(/[½¼¾⅛⅜⅝⅞]/g,c=>' '+fractions[c]).trim();
  const sign=s[0]==='-'?-1:1;
  if(/^[+-]/.test(s))s=s.slice(1).trim();
  const mixed=feetInches.exec(s),v=single.exec(s);
  let mm=NaN;
  if(mixed)mm=amount(mixed[1])*304.8+amount(mixed[2])*25.4;
  else if(v){
    let u=v[2]||unit;
    if(['feet','foot',"'"].includes(u))u='ft';
    if(['inches','inch','"'].includes(u))u='in';
    mm=amount(v[1])*units[u];
  }
  if(!Number.isFinite(mm))throw Error('Enter a length such as 150 mm, 20 cm or 5′ 6 1/2″.');
  return sign*Number(mm.toPrecision(15));
}
export function formatLength(mm,unit='mm',digits=3){
  if(!Number.isFinite(mm))return '';
  const trim=n=>Number(n.toFixed(digits));
  if(unit==='ft-in'){
    const inches=trim(Math.abs(mm)/25.4);
    const feet=Math.floor(inches/12);
    return (mm<0?'−':'')+feet+'′ '+trim(inches-feet*12)+'″';
  }
  return trim(mm/units[unit])+' '+unit;
}
// Format directly from geometry before adding annotations. Compact labels and
// arc notes cannot reliably be converted by parsing their abbreviated text.
export function wallDisplayLabel(w,unit='mm',compact=false){
  const length=value=>formatLength(value,unit,unit==='mm'?2:3);
  const calculated=compact?' calc.':' calculated';
  let label='W'+(w.index+1)+(w.approximate?' ≈ ':' · ')+length(w.length);
  if(w.derived||w.alignFirst)label+=calculated;
  if(w.rise)label+=' chord, rise '+length(w.rise)+', R '+length(radiusFromRise(w.length,w.rise))+
    (w.curveMethod==='radius'?' measured':calculated);
  return label;
}
export function clearanceMm(text,unit='mm'){
  const value=parseLength(text,unit);
  if(value<0)throw Error('Enter a distance of zero or more.');
  return value;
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

export const outlineKinds=['Duct','Beam','SunkenSlab','Girder','Column','Ceiling','Cove','Pool','Other','Grille','Channel','FirePipe','WaterPipe','Pipe','ACPipe','PlumbingPipe','Conduit','SlidingTrack','CableTray','Partition'];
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
// A whole-room ceiling follows the actual wall path, including tilted walls
// and the signed curve on each outgoing edge. A manually reshaped area detaches.
export function roomOutline(walls){
  const host=walls.find(w=>!w.rise);
  if(!host||walls.length<3||distance(walls.at(-1).end,origin)>1e-6)
    throw Error('Close the room before using the full ceiling.');
  const axis=along(host,1),dx=axis.x-host.start.x,dy=axis.y-host.start.y;
  const outline=walls.map(w=>{
    const x=w.start.x-host.start.x,y=w.start.y-host.start.y;
    return {x:x*dx+y*dy,y:y*dx-x*dy,...(w.rise?{rise:w.rise}:{})};
  });
  return {wall:host.index,outline,...outlineBounds(outline),wholeCeiling:true};
}
export function addFeature(walls, existing, f) {
  if(f.mitres!=null&&(!runKinds.has(f.kind)||f.outline||(f.rotation&&f.rotation!==90)||f.pointOnly||!Array.isArray(f.mitres)||
      f.mitres.length!==2||!f.mitres.every(Number.isFinite)||!(f.span>Math.abs(f.mitres[0]-f.mitres[1]))))
    throw Error('End cuts overlap. Increase the length or move the cut.');
  validateOutlets(walls,f);
  validateSprinklers(walls,f);
  const wall = walls[f.wall];
  if(f.stairs){
    const {count,rise,direction}=f.stairs;
    if(f.kind!=='Stair'||f.outline||!Number.isInteger(count)||count<1||count>200||
      !positive(rise)||!['along','back','across','return'].includes(direction))
      throw Error('Enter 1 to 200 equal treads, the rise per step and the uphill direction.');
  }
  for(const key of ['localSlab','upperLevel','underside','height','depth','sill']){
    if(f[key]!=null&&(!Number.isFinite(f[key])||f[key]<0))throw Error('Invalid height or depth.');
  }
  const reading=f.heightReading;
  if(reading && (!['floor','slab','beam','sunken'].includes(reading.from)||(reading.from==='sunken'&&(f.kind==='SunkenSlab'||typeof reading.slabId!=='string'||!reading.slabId))||!Number.isFinite(reading.mm)||reading.mm<0||(reading.from==='beam'&&typeof reading.beam!=='string')))throw Error('Check the height reading and its reference.');
  if(f.kind==='WallFace'){
    if(!wall||!Array.isArray(f.ends)||f.ends.length!==2||!f.ends.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y))||!(distance(...f.ends)>0)||Math.abs(f.span-distance(...f.ends))>1e-6||!Number.isFinite(f.span))throw Error('Enter two distinct wall-face endpoints.');
    return f;
  }
  if(f.edgePipe){
    if(!pipeKinds.has(f.kind)||f.outline?.length!==4||f.outline.some(p=>p.rise)||f.freeRun||f.route)
      throw Error('Check the diagonal pipe.');
    edgePipeSize(f);
  }
  if(f.freeRun && f.outline?.length!==4)throw Error('A two-end run needs four footprint corners.');
  if(f.outline){
    if(!wall || !outlineKinds.includes(f.kind))throw Error('Choose a reference edge and a supported outline type.');
    outlineBounds(f.outline);
  }
  if (!wall || (wall.rise && !f.outline)) throw Error('Select a straight reference wall.');
  const point=f.pointOnly===true;
  if(point && (!roundKinds.has(f.kind)||f.width!==0||f.span!==0||f.outline))throw Error('Invalid centre point.');
  if (!f.outline && ((!point&&!positive(f.span)) || !Number.isFinite(f.run) || (!f.mitres && (f.run<0 || f.run>wall.length+1e-7 || ((!f.rotation || gapTypes.has(f.kind)) && f.run+f.span>wall.length + 1e-7)))))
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
  if (f.kind!=='AC' && f.drop!=null && f.depth!=null && f.depth>f.drop) throw Error('The vertical depth exceeds the underside drop. Check both slab measurements.');
  if (f.drop!=null && !(Number.isFinite(f.drop)&&f.drop>=0)) throw Error('Check the drop below slab.');
  return f;
}
export function equalGaps(gap,count){
  if(!Number.isInteger(count)||count<1||count>100)throw Error('Enter 1 to 100 additional copies.');
  if(!Number.isFinite(gap)||gap<0)throw Error('Enter the distance between copies.');
  return Array(count).fill(gap);
}
export function repeatFeature(walls,existing,original,gaps,across){
  if(!original || original.pointOnly || original.outline || original.rotation || !Array.isArray(gaps)||!gaps.length||
     gaps.some(g=>!Number.isFinite(g)||g<0))throw Error('Enter a clear gap for each additional parallel object.');
  if(across && gapTypes.has(original.kind))throw Error('Repeat openings along their wall.');
  const copies=[];
  let previous=original;
  for(const gap of gaps){
    const copy={...original};delete copy.uid;delete copy.tapeReading;
    // Dimensions repeat. A fitting on another run needs its own site reading.
    delete copy.outlets;delete copy.sprinklers;
    if(across)copy.gap=previous.gap+original.width+gap;
    else {
      copy.run=previous.run+original.span+gap;
      copy.fitWall=false;delete copy.mitres;delete copy.followFaces;
      if(gapTypes.has(copy.kind)){
        copy.anchorEnd='start';copy.anchorDistance=copy.run;
      }
    }
    // Retain uncertainty in the first position even when every spacing was measured.
    if(across && !original.clearanceMeasured && original.positionSource!=='measured offsets')
      copy.positionSource='placed on plan';
    Object.assign(copy,fitBeamToWalls(walls,copy));
    addFeature(walls,[...existing,...copies],copy);
    copies.push(copy);previous=copy;
  }
  return copies;
}
export function footprint(w,f) {
  if(f.kind==='WallFace')return f.ends.map(p=>along(w,p.x,p.y));
  if(f.outline)return f.outline.map(p=>along(w,p.x,p.y));
  const rotation=(f.rotation||0)*Math.PI/180;
  const [a,b]=f.mitres||[0,0];
  return [[-a,0],[f.span-b,0],[f.span+b,f.width],[a,f.width]].map(([x,y])=>{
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
  if(opening){
    profile.openingWall=w;
    if(distance(walls[0].start,walls.at(-1).end)<1e-6){
      // The directed room boundary puts the inside consistently on one side.
      // Circular segments contribute signed area in addition to their chords.
      let area2=0;
      for(const edge of walls){
        area2+=edge.start.x*edge.end.y-edge.end.x*edge.start.y;
        if(edge.rise){
          const sweep=-4*Math.atan(2*edge.rise/edge.length);
          const radius=radiusFromRise(edge.length,edge.rise);
          area2+=radius*radius*(sweep-Math.sin(sweep));
        }
      }
      profile.winding=Math.sign(area2);
    }
  }
  if(f.outline)profile.edges=outlineEdges(points,f);
  if(roundKinds.has(f.kind)||f.shape==='round'){
    profile.center={x:(points[0].x+points[2].x)/2,y:(points[0].y+points[2].y)/2};
    profile.radius=f.width/2;
  }
  const extraFaces=objects.filter(o=>o.kind==='WallFace'&&o!==original).map(o=>{
    const [start,end]=footprint(walls[o.wall],o);
    return {start,end,length:distance(start,end)};
  });
  const fit=opening||f.kind==='WallFace'?null:boundaryFit(walls,profile);
  const faces=[...walls,...extraFaces];
  const gaps=faceGuides(faces,profile);
  // On a sloping beam the horizontal/vertical centre ray can exit through
  // the long edge, partway down the span. Measure from each actual end.
  if(f.kind==='Beam'&&!f.outline&&!f.rotation&&f.span>f.width&&!fit?.outside){
    const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    const a=mid(points[0],points[3]),b=mid(points[1],points[2]);
    const dx=b.x-a.x,dy=b.y-a.y;
    if(Math.min(Math.abs(dx),Math.abs(dy))>1e-6){
      const axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
      const sides=axis==='x'?['Left','Right']:['Top','Bottom'];
      const ends=a[axis]<b[axis]?[a,b]:[b,a];
      for(const [i,side] of sides.entries()){
        const index=gaps.findIndex(g=>g.side===side);
        if(index>=0)gaps[index]=faceGuides(faces,{points:[ends[i]]}).find(g=>g.side===side);
      }
    }
  }
  // Match the 0.01 mm review precision without changing the actual geometry.
  // Small conversions at a flush wall can leave its ray pointing just past the face.
  const halfStep=0.005;
  if(fit?.outside){
    for(const g of gaps)if(!g.end){
      const opposite={Left:'Right',Right:'Left',Top:'Bottom',Bottom:'Top'}[g.side];
      const at=faceGuides(walls,{points:[g.start]}).find(q=>q.side===opposite);
      if(at?.end){
        const outside=at.mm>=halfStep;
        Object.assign(g,{mm:outside?-at.mm:0,end:at.end,wall:at.wall,outside});
      }
    }
    if(fit.outside<halfStep)fit.outside=0;
  }
  // A square pipe end stops at the nearer corner of a sloping wall.
  // Use that same point for the guide, the editable gap and the saved plan.
  if(f.route?.edgeTape&&!f.route.turn&&f.route.endWidth==null&&points.length===4){
    const angle=w.angle+f.route.angle,quarter=Math.round(angle/90);
    const side=['Right','Bottom','Left','Top'][(quarter%4+4)%4];
    const g=gaps.find(g=>g.side===side),face=walls[g?.wall];
    const axis=quarter%2?'y':'x';
    if(face&&!face.rise&&Math.abs(angle-quarter*90)<1e-6&&
       Math.abs(face.start[axis]-face.end[axis])>.001){
      const corners=[points[1],points[2]].map(p=>faceGuides(faces,{points:[p]}).find(q=>q.side===side));
      // A step or recess can put the two edges on different walls.
      if(corners.every(c=>c?.wall===g.wall)){
        const near=corners[0].mm<corners[1].mm?corners[0]:corners[1];
        Object.assign(g,near,{mm:near.mm<halfStep?0:near.mm});
      }
    }
  }
  return {profile,gaps,fit};
}
// The two tape endpoints are stored in the object's reference wall coordinates.
export function tapeStillFits(f,walls,objects){
  const r=f.tapeReading, host=walls[f.wall];
  if(!r)return true;
  if(!host||![r.mm,r.from?.x,r.from?.y,r.to?.x,r.to?.y].every(Number.isFinite))return false;
  const start=along(host,r.from.x,r.from.y), end=along(host,r.to.x,r.to.y);
  let target=walls[r.wall];
  if(r.face){
    const face=objects.find(o=>o.kind==='WallFace'&&o.uid===r.face);
    if(!face)return false;
    const [a,b]=footprint(walls[face.wall],face);
    target={start:a,end:b};
  }
  const tol=0.021; // Applying a tape already allows 0.02 mm at the target.
  if(!target||Math.abs(distance(start,end)-r.mm)>tol||distance(closestFacePoint(target,start),end)>tol)return false;
  if(gapTypes.has(f.kind))return [f.run,f.run+f.span].some(x=>distance(start,along(host,x))<=tol);
  const points=footprint(host,f);
  if(roundKinds.has(f.kind)||f.shape==='round'){
    const centre={x:(points[0].x+points[2].x)/2,y:(points[0].y+points[2].y)/2};
    return Math.abs(distance(start,centre)-f.width/2)<=tol;
  }
  return points.some((a,i)=>{
    const b=points[(i+1)%points.length],length=distance(a,b);
    return length>0 && distance(start,closestFacePoint({start:a,end:b,length,rise:f.outline?.[i].rise},start))<=tol;
  });
}
export function referenceText(f,walls,objects) {
  const wall='W'+(f.wall+1);
  const mm=value=>Number(value.toFixed(3));
  if(f.tapeReading){
    const r=f.tapeReading;
    if(walls&&!tapeStillFits(f,walls,objects))return 'Recheck tape · previous reading '+r.mm+' mm';
    return 'Recorded tape to '+(r.wall==null?'separate wall face':'W'+(r.wall+1))+' · '+r.mm+' mm';
  }
  if(f.route)return f.route.parent?'Connected to another section':'Route starts near '+wall;
  if(f.kind==='WallFace')return wall+' · endpoints '+f.ends.map(p=>mm(p.x)+', '+mm(p.y)).join(' to ');
  if(f.outline)return wall+' start · along / across offsets in mm: '+f.outline.map(p=>mm(p.x)+'/'+mm(p.y)+(p.rise?' (curve '+mm(p.rise)+')':'')).join(', ');
  const run=mm(f.run);
  if(gapTypes.has(f.kind))return wall+' · start gap '+run+' mm';
  if(f.fitWall&&f.followFaces)return wall+' · wall to wall · clear gap '+mm(f.gap)+' mm';
  const side=f.side===1?'right':'left';
  const angle=f.rotation?' · rotation '+f.rotation+'°':'';
  return wall+' · start '+run+' mm · offset '+mm(f.gap)+' mm '+side+' of wall direction'+angle;
}
function pathCentre(points){
  const opposite=points[2]||points[1];
  return {x:(points[0].x+opposite.x)/2,y:(points[0].y+opposite.y)/2};
}
export function featurePath(w,f){
  const points=footprint(w,f);
  const path={layer:f.kind,points,closed:f.kind!=='WallFace',feature:f,...((roundKinds.has(f.kind)||f.shape==='round')?{center:pathCentre(points),radius:f.width/2}:{})};
  if(f.outline?.some(p=>p.rise)){
    const edges=outlineEdges(points,f);
    path.bulges=edges.map(e=>2*e.rise/e.length);
    path.extrema=edges.flatMap(arcExtrema);
  }
  return path;
}
export function geometry(steps, features, slab) {
  const walls=wallsFor(steps), paths=[], notes=[];
  for (const w of walls) {
    let cursor=0;
    const openings=features.filter(f=>f.wall===w.index && gapTypes.has(f.kind)).sort((a,b)=>a.run-b.run);
    for (const f of openings) {
      if (f.run>cursor) paths.push({layer:'Wall',wallIndex:w.index,points:[along(w,cursor),along(w,f.run)]});
      notes.push({p:along(w,f.run+f.span/2),feature:f,text:featureName(f)+' · '+sizeText(f)+' · W'+(w.index+1)+' start gap '+Number(f.run.toFixed(3))+' mm, end gap '+Number((w.length-f.run-f.span).toFixed(3))+' mm · '+(f.tapeReading?referenceText(f,walls,features)+' · ':'')+levels(f,slab)});
      cursor=f.run+f.span;
    }
    if (cursor<w.length) paths.push({layer:'Wall',wallIndex:w.index,points:[along(w,cursor),w.end],bulge:2*w.rise/w.length});
    notes.push({wallIndex:w.index,p:along(w,w.length/2,w.rise),text:'W'+(w.index+1)+(w.approximate?' ≈ ':' · ')+Number(w.length.toFixed(2))+(w.derived||w.alignFirst?' calculated':'')+(w.rise?' chord, rise '+Number(w.rise.toFixed(2))+', R '+Number(radiusFromRise(w.length,w.rise).toFixed(2))+(w.curveMethod==='radius'?' measured':' calculated'):'')+' mm'});
  }
  for (const f of features.filter(f=>!gapTypes.has(f.kind))) {
    const w=walls[f.wall],path=featurePath(w,f),{points}=path;
    const center=path.center??pathCentre(points);
    if(f.kind!=='Sprinkler'||!f.sprinklers?.length)paths.push(path);
    for(const [headIndex,head] of (f.sprinklers||[]).entries()){
      const mark=sprinklerMark(walls,f,head);
      if(!mark)continue;
      const {p,base}=mark,part={feature:f,headIndex,layer:'Sprinkler'};
      if(base)paths.push({...part,points:[base,p],branch:true});
      paths.push({...part,points:[p],center:p,radius:0,headPoint:true,facing:mark.facing});
      notes.push({feature:f,headIndex,p,text:sprinklerText(walls,f,head)});
    }
    if(f.kind==='Sprinkler'&&f.sprinklers?.length)continue;
    if(f.stairs){
      const {count,direction}=f.stairs;
      const across=['across','return'].includes(direction),reverse=['back','return'].includes(direction);
      const point=(u,v)=>{
        if(reverse)u=1-u;
        if(across)[u,v]=[v,u];
        return {x:points[0].x+(points[1].x-points[0].x)*u+(points[3].x-points[0].x)*v,
                y:points[0].y+(points[1].y-points[0].y)*u+(points[3].y-points[0].y)*v};
      };
      const line=(...points)=>paths.push({layer:'Stair',feature:f,points});
      for(let i=1;i<count;i++)line(point(i/count,0),point(i/count,1));
      line(point(.15,.5),point(.85,.5));line(point(.7,.35),point(.85,.5),point(.7,.65));
    }
    for(const arc of walls.filter(w=>w.rise)){
      if(path.bulges||f.kind==='WallFace')continue;
      const mm=arcFootprintGap(arc,path);
      if(!path.nearestCurve || mm<path.nearestCurve.mm)path.nearestCurve={wall:arc.index,mm};
    }
    const gapText=path.nearestCurve?' · calculated gap to curved W'+(path.nearestCurve.wall+1)+' '+Number(path.nearestCurve.mm.toFixed(2))+' mm':'';

    notes.push({p:center,feature:f,gapText,text:featureName(f)+' · '+sizeText(f)+' · '+referenceText(f,walls,features)+' · '+levels(f,slab,features)+gapText});
    const frame=f.outlets?.length&&ductFrame(walls,f);
    if(frame)for(const [outletIndex,o] of f.outlets.entries()){
      const box=outletBox(frame,o),part={layer:'Grille',feature:f,outletIndex};
      paths.push({...part,points:box.points,closed:true});
      for(const points of box.slats)paths.push({...part,points,closed:false});
      const face=o.face==='bottom'?'Underneath':frame[o.face]+' side';
      const mm=n=>Number(n.toFixed(3))+' mm';
      notes.push({feature:f,outletIndex,p:frame.at(box.x,box.y+o.depth/2),
        text:'Outlet '+(outletIndex+1)+' '+face+' '+mm(o.length)+' x '+mm(o.depth)+' · '+(o.fromEnd?frame.end:frame.start)+' gap '+mm(o.offset)+
          (o.face==='bottom'?' · '+frame.a+' gap '+mm(box.y)+' · below duct '+mm(o.drop):'')+(o.checked?'':' · check position')});
    }
  }
  return {walls,paths,notes,slab};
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
// Keep backgrounds behind the measured outlines even if the slab was added last.
// Do not reorder the actual object list or renumber labels in the export.
export function drawingOrder(paths){
  if(!paths.some(p=>p.layer==='SunkenSlab'))return paths;
  return [...paths.filter(p=>p.layer==='SunkenSlab'),...paths.filter(p=>p.layer!=='SunkenSlab')];
}
export function exportDxf(scene,plot) {
  const objects=[...new Set(scene.notes.map(n=>n.feature).filter(Boolean))];
  return writeCad({...scene,paths:drawingOrder(scene.paths)}, n=>{
    const f=n.feature;
    if(!f||n.outletIndex!=null||n.headIndex!=null)return {};
    const gaps=obstacleClearances(scene.walls,objects,f).gaps;
    const level=resolveLevels(f,scene.slab,objects);
    const drop=f.kind==='Beam'?measuredBeamDrop(f,scene.slab,objects):level.drop;
    return {gaps,drop,edgePipe:f.edgePipe?edgePipeSize(f):null,slab:scene.slab,opening:gapTypes.has(f.kind),heightConflict:level.heightConflict,
      label:catalogue[f.kind]?.label||f.kind,pipe:pipeKinds.has(f.kind),round:roundKinds.has(f.kind),
      tape:f.route&&!f.route.turn?routeTapeLength(f.route):null};
  },plot);
}

export const runKinds = new Set([...routeKinds,'Beam','SunkenSlab','Girder','Grille','SlidingTrack','Partition']);

// Cut perpendicular to the run, at the two limits of its overlap with a column.
export function columnSplit(walls, run, column) {
  if(column.kind!=='Column')return null;
  return crossingCut(walls,run,column);
}
export function crossingCut(walls,run,column){
  if (!runKinds.has(run.kind) || run.route?.endWidth!=null || column.pointOnly || gapTypes.has(column.kind) || (run.outline && !run.freeRun&&!run.route) ||
      column.outline?.some(p=>p.rise)) return null;
  const frame=straightFrame(walls,run);
  if(!frame)return null;
  const a=frame.at(0,0),b=frame.at(frame.L,0),d=frame.at(0,frame.W);
  const length=distance(a,b), width=distance(a,d), eps=.000001;
  if (!(length>eps && width>eps)) return null;
  const u={x:(b.x-a.x)/length,y:(b.y-a.y)/length};
  const v={x:(d.x-a.x)/width,y:(d.y-a.y)/width};
  const poly=footprint(walls[column.wall],column).map(p=>({
    x:(p.x-a.x)*u.x+(p.y-a.y)*u.y, y:(p.x-a.x)*v.x+(p.y-a.y)*v.y
  }));
  let lo,hi;
  if(column.shape==='round'||roundKinds.has(column.kind)){
    const x=(poly[0].x+poly[2].x)/2,y=(poly[0].y+poly[2].y)/2,r=column.width/2;
    const dy=Math.max(0,-y,y-width);
    if(dy>=r-eps)return null;
    const dx=Math.sqrt(r*r-dy*dy);lo=x-dx;hi=x+dx;
  }else{
    const ys=poly.map(p=>p.y);
    if(Math.max(...ys)<=eps||Math.min(...ys)>=width-eps)return null;
    // Use actual contacts inside the strip. A concave outline can enter it
    // more than once, so only offer a single cut for convex outlines.
    const turns=poly.map((p,i)=>{
      const q=poly[(i+1)%poly.length],s=poly[(i+2)%poly.length];
      return (q.x-p.x)*(s.y-q.y)-(q.y-p.y)*(s.x-q.x);
    });
    if(turns.some(t=>t>eps)&&turns.some(t=>t< -eps))return null;
    const xs=[];
    for(const [i,p] of poly.entries()){
      if(p.y>=0&&p.y<=width)xs.push(p.x);
      const q=poly[(i+1)%poly.length];
      for(const y of [0,width])if((p.y<y&&q.y>y)||(p.y>y&&q.y<y))
        xs.push(p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y));
    }
    if(!xs.length)return null;
    lo=Math.min(...xs);hi=Math.max(...xs);
  }
  if(lo<=eps || hi>=length-eps || (hi-lo<=eps&&column.kind!=='WallFace'))return null;
  try{
    const cut=splitRun(walls,run,lo,hi);
    for(const piece of cut.pieces){
      if(column.approximate)piece.approximate=true;
      if(column.positionSource!=='measured offsets'&&!(column.fitWall&&column.clearanceMeasured))
        piece.positionSource='placed on plan';
    }
    return cut;
  }catch{return null;}
}

// A cardinal gap is measured along the plan axes at the object's centreline.
// Translating along that same axis keeps the opposite target point on its face.
export function gapMovement(f,wall,side){
  const sign={Left:1,Right:-1,Top:1,Bottom:-1}[side];
  if(!sign || f.outline || f.kind==='WallFace')return null;
  const t=wall.angle*Math.PI/180;
  const horizontal=side==='Left'||side==='Right';
  const clean=n=>Math.abs(n)<1e-9?0:n;
  const run=clean(sign*(horizontal?Math.cos(t):Math.sin(t)));
  const across=clean(sign*(horizontal?-Math.sin(t):Math.cos(t))*(f.side??1));
  if((f.fitWall&&run!==0)||(gapTypes.has(f.kind)&&across!==0))return null;
  return {run,across};
}

// The first corner stays fixed. The opposite corner moves in the object's
// own axes even when the reference wall is reversed or tilted.
export function dragDimensions(wall,f,dx,dy){
  const a=wall.angle*Math.PI/180,t=(f.rotation||0)*Math.PI/180;
  const along=dx*Math.cos(a)+dy*Math.sin(a),across=(-dx*Math.sin(a)+dy*Math.cos(a))*(f.side??1);
  const limit=v=>Math.round(v);
  const span=limit(f.span+along*Math.cos(t)+across*Math.sin(t));
  if(gapTypes.has(f.kind))return span>0&&wall.length>f.run?{span:Math.min(wall.length-f.run,span)}:null;
  const width=limit(f.width+across*Math.cos(t)-along*Math.sin(t));
  if(roundKinds.has(f.kind)||f.shape==='round'){
    const diameter=Math.abs(along)>Math.abs(across)?span:width;
    return diameter>0?{span:diameter,width:diameter}:null;
  }
  return span>0&&width>0?{span,width}:null;
}

export function setWallGap(walls,objects,f,side,mm,original=f){
  const before=obstacleClearances(walls,objects,f,original).gaps;
  const g=before.find(g=>g.side===side);
  const delta=gapMovement(f,walls[f.wall],side);
  if(!g?.end||!delta||!Number.isFinite(mm)||mm<0)throw Error('Choose an editable wall gap and enter a distance in millimetres.');
  const move=mm-g.mm;
  const clean=n=>Math.abs(n)<1e-7?0:n;
  const next={...f,run:clean(f.run+move*delta.run)};
  if(!gapTypes.has(f.kind))next.gap=clean(f.gap+move*delta.across);
  const fitted=fitBeamToWalls(walls,next);
  addFeature(walls,objects.filter(o=>o!==original),fitted);
  const {gaps:readings,fit}=obstacleClearances(walls,objects,fitted,original);
  if(fit?.outside)throw Error('This gap would move the object past the opposite face.');
  const opposite={Left:'Right',Right:'Left',Top:'Bottom',Bottom:'Top'}[side];
  if(before.find(g=>g.side===opposite)?.end && !readings.find(g=>g.side===opposite)?.end)
    throw Error('This gap would move the object past the opposite face.');
  const after=readings.find(g=>g.side===side);
  if(!after?.end || Math.abs(after.mm-mm)>1e-5 || (after.wall!==g.wall||distance(after.end,g.end)>1e-5&&fitted===next))
    throw Error('Another wall interrupts this measurement. Choose the face again.');
  return fitted;
}

// Surveyed services keep the tape reading and its reference even when a beam moves.
// A beam selected in a live preview may not have a saved identifier yet.
// Assign it to the survey only when an object actually references the beam.
const previewIds=new WeakMap();
export const beamId=f=>f.uid??previewIds.get(f);
export function previewBeamId(f,id){
  if(!beamId(f))previewIds.set(f,id);
  return beamId(f);
}
export function commitBeamIds(objects){
  const used=new Set(objects.filter(f=>f.heightReading?.from==='beam').map(f=>f.heightReading.beam));
  for(const f of objects)if(f.heightReading?.from==='sunken')used.add(f.heightReading.slabId);
  for(const f of objects)if(!f.uid&&previewIds.has(f)&&used.has(beamId(f)))f.uid=beamId(f);
}
export function bottomHeight(f,slab,objects=[],seen=new Set()){
  if(seen.has(f))return null;
  seen.add(f);
  const reading=f.heightReading, local=f.localSlab??f.upperLevel??slab;
  if(!reading)return f.underside??(Number.isFinite(local)&&Number.isFinite(f.drop)?local-f.drop:null);
  if(reading.from==='floor')return reading.mm;
  if(reading.from==='slab')return Number.isFinite(local)?local-reading.mm:null;
  if(reading.from==='sunken'){
    const ref=objects.find(o=>o.kind==='SunkenSlab'&&beamId(o)===reading.slabId);
    const bottom=ref&&bottomHeight(ref,slab,objects,seen);
    return bottom==null?null:bottom-reading.mm;
  }
  const beam=reading.beam&&objects.find(o=>beamId(o)===reading.beam && ['Beam','Girder'].includes(o.kind));
  if(!beam)return null;
  const beamFloor=bottomHeight(beam,slab,objects,seen);
  return beamFloor==null?null:beamFloor-reading.mm;
}
export function readingLabel(f,slab,objects){
  const r=f.heightReading;
  if(!r)return '';
  const beam=r.from==='beam'&&objects.find(o=>beamId(o)===r.beam);
  const ref=r.from==='sunken'?'below sunken slab':r.from==='floor'?'above floor':r.from==='slab'?'below slab':'below '+(beam?featureName(beam)+' (W'+(beam.wall+1)+')':'referenced beam');
  const bottom=bottomHeight(f,slab,objects);
  return r.mm+' mm '+ref+(bottom==null?' · measure '+(r.from==='beam'?'beam underside':'slab height')+' from floor':r.from==='floor'?'':' · bottom '+Number(bottom.toFixed(2))+' mm above floor');
}
export function resolvedDuct(f,slab,objects){return resolveLevels(f,slab,objects);}
function resolveLevels(f,slab,objects){
  const base=f.localSlab??slab,h=bottomHeight(f,slab,objects);
  const drop=f.heightReading?.from==='slab'?f.heightReading.mm:
    Number.isFinite(h)&&Number.isFinite(base)?base-h:f.heightReading?null:f.drop;
  const mismatch=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)>=.005;
  const heightConflict=mismatch(drop,f.drop)||mismatch(h,f.underside);
  // A floor reading can establish installation height without a slab reading.
  const measuredBottom=(f.heightReading && f.heightReading.from!=='slab')||f.underside!=null;
  return {...f,drop,heightConflict,floorBottom:measuredBottom?h:null};
}

export function routePoint(r,at){
  const rad=r.angle*Math.PI/180, cs=Math.cos(rad),sn=Math.sin(rad);
  const t=r.turn||0;
  const radius=(r.radius||0)+r.width/2;
  const theta=t?at/radius:0;
  const x=t?radius*Math.sin(theta):at,y=t*radius*(1-Math.cos(theta));
  return {x:r.start.x+x*cs-y*sn,y:r.start.y+x*sn+y*cs};
}
export function routeLength(r){return r.turn?(r.radius+r.width/2)*Math.PI/2:r.length;}
// A bit per adjoining elbow. Each visible face sits half a width inside
// its virtual corner. A flat end or a straight continuation adds nothing.
export function edgeLabel(sides){
  return ['Start to end','Edge to end','Start to near edge','Gap between facing edges'][sides];
}
export function edgeAllowance(width,sides){
  return sides===3?width:sides?width/2:0;
}
// Project the facing edges onto the leg axis. The elbow tangent is not
// the tape origin. A short auto bend can have a smaller radius on either end.
export function routeTapePoints(chain,index){
  const r=chain[index].route;
  if(r.turn)throw Error('Choose a straight leg.');
  const before=r.edgeSides&1?chain[index-1].route.radius:0;
  const after=r.edgeSides&2?chain[index+1].route.radius:0;
  return [routePoint(r,-before),routePoint(r,r.length+after)];
}
export function routeTapeLength(r){
  return (r.cornerLength??r.length)-edgeAllowance(r.width,r.edgeSides);
}
// Project the start face into wall-local axes. Only the transverse
// coordinate changes for a square run. Preserve the sign of a flush gap.
export function startFaceOffsets(angle,width){
  const t=angle*Math.PI/180;
  const projection=n=>Math.abs(n)<1e-10?0:Math.abs(n)*width/2;
  return [projection(Math.sin(t)),projection(Math.cos(t))];
}
export function startFromEdge(gap,pad){
  return gap<0||Object.is(gap,-0)?gap-pad:gap+pad;
}
export function routeFootprint(r){
  if(!r.start || ![r.start.x,r.start.y,r.angle,r.width].every(Number.isFinite)||!(r.width>0)||![0,1,-1].includes(r.turn)||
     (r.turn?!positive(r.radius):!positive(r.length)))throw Error('Enter a measured width and a positive length or inside bend radius.');
  if(r.endWidth!=null&&(!positive(r.endWidth)||r.turn))throw Error('Use two positive widths on a straight transition.');
  const endWidth=r.endWidth??r.width;
  const length=routeLength(r),end=routePoint(r,length),t=r.angle*Math.PI/180;
  const cross=(p,angle,d)=>({x:p.x-Math.sin(angle)*d,y:p.y+Math.cos(angle)*d});
  const points=[cross(r.start,t,-r.width/2),cross(end,t+r.turn*Math.PI/2,-endWidth/2),cross(end,t+r.turn*Math.PI/2,endWidth/2),cross(r.start,t,r.width/2)];
  if(r.turn){
    const sag=1-Math.SQRT1_2;
    points[0].rise=-r.turn*(r.radius+(r.turn>0?r.width:0))*sag;
    points[2].rise=r.turn*(r.radius+(r.turn<0?r.width:0))*sag;
  }
  return points;
}
// Tape readings run between virtual centreline intersections. A quarter
// circle consumes one centre radius on each adjacent leg. Precompute both
// cuts before rebuilding so an edited elbow cannot move the measured ends.
function cornerCuts(objects,byId){
  const links=new Map(),radii=new Map();
  const attach=(leg,side,bend)=>{
    const r=leg?.route;
    if(!r||r.turn||r.endWidth!=null||r.width!==bend.route.width||
       (!r.toWall&&!positive(r.cornerLength)))throw Error('Use matching widths and straight distances on both sides of a bend.');
    const ends=links.get(leg.uid)??{};
    if(ends[side])throw Error('Only one bend can start at this end. Use a branch for another pipe.');
    ends[side]=bend;links.set(leg.uid,ends);
  };
  for(const f of objects){
    const r=f.route;
    if(!r)continue;
    if(r.autoBend&&!r.cornerBend)throw Error('Check the automatic bend connection.');
    if(r.cornerBend){
      if(![1,-1].includes(r.turn)||r.station!=null||r.relativeAngle!==0||!positive(r.width))throw Error('A rounded turn must follow a straight run.');
      attach(byId.get(r.parent),'end',f);
      if(!r.autoBend){
        if(!positive(r.radius))throw Error('The distance to the corner must exceed half the pipe width.');
        radii.set(f.uid,r.radius+r.width/2);
      }
    }
    if(byId.get(r.parent)?.route?.cornerBend&&r.station==null){
      if(r.relativeAngle!==0)throw Error('Continue straight after the bend.');
      attach(f,'start',byId.get(r.parent));
    }
  }
  // Use one width for the sketched centre radius, tightening it on short
  // runs. Exact user readings always win. Leave a real straight between arcs.
  for(const [uid,ends] of links){
    const r=byId.get(uid).route;
    if(r.toWall)continue;
    const bends=Object.values(ends),autos=bends.filter(f=>f.route.autoBend);
    if(!autos.length)continue;
    const fixed=bends.reduce((sum,f)=>sum+(f.route.autoBend?0:radii.get(f.uid)),0);
    const available=(r.cornerLength-fixed-.01)/autos.length;
    for(const f of autos){
      if(!(available>r.width/2+.001))throw Error('Too short for this bend. Check the gap and pipe width.');
      radii.set(f.uid,Math.min(radii.get(f.uid)??r.width,available));
    }
  }
  return (f,r)=>{
    const ends=links.get(f.uid);
    if(r.edgeTape)r.edgeSides=(ends?.start?1:0)+(ends?.end?2:0);
    else delete r.edgeSides;
    if(r.cornerBend)r.radius=radii.get(f.uid)-r.width/2;
    if(ends||r.cornerLength!=null){
      const cut=radii.get(ends?.start?.uid)??0;
      if(r.toWall){
        if(ends?.end)throw Error('Detach the wall end before adding a bend.');
      }else{
        r.length=r.cornerLength-cut-(radii.get(ends?.end?.uid)??0);
        if(!(r.length>.001))throw Error('Bends overlap. Check the distance between corners.');
      }
    }
  };
}
export function rebuildRoutes(objects,walls){
  const byId=new Map(), done=new Map(),visiting=new Set();
  for(const f of objects)if(f.uid){
    if(typeof f.uid!=='string'||f.uid.length>100||byId.has(f.uid))throw Error('Duplicate or invalid object identifier.');
    byId.set(f.uid,f);
  }
  const cut=cornerCuts(objects,byId);
  const rebuild=f=>{
    if(!f.route)return f;
    if(done.has(f))return done.get(f);
    if(visiting.has(f)||!f.uid)throw Error('Invalid route connection.');
    visiting.add(f);
    if(!routeKinds.has(f.kind))throw Error('Choose a supported service for the route.');
    const r={...f.route};
    cut(f,r);
    if(r.parent){
      const source=byId.get(r.parent);
      if(!source?.route||source.kind!==f.kind||source.wall!==f.wall)throw Error('The connected section is missing.');
      const parent=rebuild(source).route,length=routeLength(parent);
      const at=r.station??length;
      if(!Number.isFinite(at)||at<0||at>length+1e-7)throw Error('Branch distance exceeds the parent section.');
      r.start=routePoint(parent,at);
      if(!Number.isFinite(r.relativeAngle))throw Error('Enter the turn direction.');
      r.angle=parent.angle+(parent.turn?parent.turn*at/(parent.radius+parent.width/2)*180/Math.PI:0)+r.relativeAngle;
    }
    if(r.toWall===true&&walls){
      if(!walls[f.wall])throw Error('Select a reference wall for the route.');
      r.length=remainingRun(walls,walls[f.wall],r,r.edgeTape===true);
      const prev=done.get(byId.get(r.parent))?.route;
      if(prev?.cornerBend&&r.station==null)r.cornerLength=r.length+prev.radius+r.width/2;
    }
    const outline=routeFootprint(r);
    const next={...f,route:r,outline,...outlineBounds(outline),gap:0,side:1};
    visiting.delete(f);done.set(f,next);return next;
  };
  return objects.map(rebuild);
}
export function closestFacePoint(edge,p){
  const {start:a,end:b}=edge,length=distance(a,b);
  const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  if(edge.rise){
    const r=radiusFromRise(length,edge.rise),offset=edge.rise-Math.sign(edge.rise)*r;
    const center={x:(a.x+b.x)/2-dy*offset,y:(a.y+b.y)/2+dx*offset};
    const d=distance(p,center);
    if(d>1e-8){
      const q={x:center.x+(p.x-center.x)*r/d,y:center.y+(p.y-center.y)*r/d};
      if((dx*(q.y-a.y)-dy*(q.x-a.x))*edge.rise>=-1e-6)return q;
    }
    return distance(p,a)<distance(p,b)?a:b;
  }
  const run=Math.max(0,Math.min(length,(p.x-a.x)*dx+(p.y-a.y)*dy));
  return {x:a.x+run*dx,y:a.y+run*dy};
}
export function shiftFootprint(f,w,dx,dy){
  const a=w.angle*Math.PI/180,run=dx*Math.cos(a)+dy*Math.sin(a),across=-dx*Math.sin(a)+dy*Math.cos(a);
  const shift=p=>({...p,x:p.x+run,y:p.y+across});
  if(f.route)return {...f,route:{...f.route,start:shift(f.route.start)}};
  if(f.ends)return {...f,ends:f.ends.map(shift)};
  if(f.outline){const outline=f.outline.map(shift),next={...f,outline,...outlineBounds(outline)};delete next.wholeCeiling;return next;}
  if(f.fitWall && Math.abs(run)>1e-6 || gapTypes.has(f.kind)&&Math.abs(across)>1e-6)throw Error('This object slides along its available direction. Choose a different wall face.');
  const next={...f,run:f.run+run};
  if(gapTypes.has(f.kind)){next.anchorEnd='start';next.anchorDistance=next.run;next.positionSource='measured offsets';}
  else next.gap=f.gap+across*f.side;
  return next;
}

export function wallDirection(dx,dy,lockStraight=false){
  const angle=(Math.atan2(dy,dx)*180/Math.PI+360)%360;
  const axis=Math.round(angle/90)*90;
  const snapped=lockStraight||Math.abs(angle-axis)<=7;
  return {angle:snapped?axis%360:angle,snapped};
}

// The probe sits inside the surveyed area. Verify both sides of the beam meet
// the same faces at the same distance before promising a rectangular end cut.
export function beamSpan(walls,point,width,vertical=false){
  if(!walls.length||distance(walls[0].start,walls.at(-1).end)>1e-6)throw Error('Close the boundary or use two measured ends.');
  const sides=vertical?['Top','Bottom']:['Left','Right'];
  const across=vertical?'x':'y',alongAxis=vertical?'y':'x';
  const sample=p=>{
    const guides=faceGuides(walls,{points:[p],center:p,radius:0});
    return sides.map(side=>guides.find(g=>g.side===side));
  };
  const faces=sample(point);
  if(!faces.every(g=>g?.end)||faces[0].wall===faces[1].wall)throw Error('Choose a point between two room walls.');
  if(!(width>0&&Number.isFinite(width)))throw Error('Enter a positive width.');
  const lo=point[across]-width/2,hi=lo+width;
  // Between boundary vertices and arc extrema, the order of wall crossings is constant.
  // Probe each strip so a narrow recess inside the beam width cannot be skipped.
  const cuts=[lo,hi,...walls.flatMap(w=>[w.start,...arcExtrema(w)]).map(p=>p[across]).filter(v=>v>lo&&v<hi)].sort((a,b)=>a-b);
  const extents=walls.flatMap(w=>[w.start,w.end,...arcExtrema(w)]).map(p=>p[alongAxis]);
  for(let i=1;i<cuts.length;i++){
    if(cuts[i]-cuts[i-1]<1e-7)continue;
    const at=(cuts[i]+cuts[i-1])/2,p={[across]:at,[alongAxis]:point[alongAxis]};
    const edge=sample(p);
    if(edge.some((g,k)=>!g?.end||g.wall!==faces[k].wall||Math.abs(g.end[alongAxis]-faces[k].end[alongAxis])>.001||
      walls[g.wall].rise||Math.abs(walls[g.wall].start[alongAxis]-walls[g.wall].end[alongAxis])>.001))
      throw Error('An end meets a step or tilted face. Use two measured ends here.');
    const ray={start:p,end:{...p,[alongAxis]:Math.max(...extents)+1}};
    ray.length=distance(ray.start,ray.end);
    let hits=0;
    for(const w of walls){
      if(w.rise){hits+=curvedIntersections(ray,w).length;continue;}
      if((w.start[across]>at)===(w.end[across]>at))continue;
      const t=(at-w.start[across])/(w.end[across]-w.start[across]);
      if(w.start[alongAxis]+t*(w.end[alongAxis]-w.start[alongAxis])>p[alongAxis])hits++;
    }
    if(hits%2===0)throw Error('Choose a point inside the room.');
  }
  return {a:faces[0].end,b:faces[1].end,walls:faces.map(g=>g.wall)};
}

// A centreline ending on a wall is only a valid flush connection when the
// whole end fits the face and neither side crosses a recess on the way.
function fitsRun(walls,a,b,width){
  const length=distance(a,b);
  if(length<.001)return false;
  const x=(b.y-a.y)*width/(2*length),y=(a.x-b.x)*width/(2*length);
  const points=[[a,1],[b,1],[b,-1],[a,-1]].map(([p,s])=>({x:p.x+s*x,y:p.y+s*y}));
  return !boundaryFit(walls,{points}).outside;
}
function onFace(w,p,width){
  return !w.rise&&distance(closestFacePoint(w,p),p)<1e-6&&
    Math.min(distance(w.start,p),distance(w.end,p))>=width/2-1e-6;
}

// Two-end placement may start at either end of a span. Keep the first
// position across the run; only correct finger drift close to a wall.
export function snapRunEnds(walls,start,end,width,tolerance){
  const free={a:start,b:end,attached:[]};
  if(!(tolerance>0)||distance(start,end)<1)return free;
  const hits=p=>walls.map(w=>{
    const q=closestFacePoint(w,p);
    return {w,q,d:distance(p,q)};
  }).filter(h=>h.d<=tolerance).sort((a,b)=>a.d-b.d);
  const first=hits(start),last=hits(end);
  if(width===0){
    const a=first[0]?.q??start,b=last[0]?.q??end;
    return distance(a,b)<1?free:{a,b,attached:[first[0],last[0]].filter(Boolean).map(h=>h.w.index)};
  }
  for(const [reverse,targets] of [[false,last],[true,first]]){
    for(const {w} of targets){
      if(w.rise)continue;
      const from=reverse?end:start,to=reverse?start:end;
      const stop=closestFacePoint(w,from);
      const drift=Math.hypot(stop.x-to.x,stop.y-to.y);
      if(drift>Math.max(tolerance,distance(from,stop)*.05)||!onFace(w,stop,width)||distance(from,stop)<1)continue;
      const attached=[w.index];
      let origin=from;
      if(!reverse){
        const opposite=first.find(h=>h.w!==w&&onFace(h.w,h.q,width)&&
          Math.abs(Math.sin((h.w.angle-w.angle)*Math.PI/180))<1e-8);
        if(opposite){origin=opposite.q;attached.unshift(opposite.w.index);}
      }
      if(!fitsRun(walls,origin,stop,width))continue;
      return reverse?{a:stop,b:origin,attached}:{a:origin,b:stop,attached};
    }
  }
  return free;
}

// Older saved beams store only their footprint. Offer wall-gap editing when both
// measured ends coincide with the faces that a new wall-to-wall span would use.
export function savedBeamAxis(walls,f){
  if(!runKinds.has(f.kind)||!f.freeRun)return null;
  const [a,b,c,d]=footprint(walls[f.wall],f);
  const first={x:(a.x+d.x)/2,y:(a.y+d.y)/2},last={x:(b.x+c.x)/2,y:(b.y+c.y)/2};
  const vertical=Math.abs(first.x-last.x)<0.001;
  if(!vertical&&Math.abs(first.y-last.y)>=0.001)return null;
  try{
    const span=beamSpan(walls,{x:(first.x+last.x)/2,y:(first.y+last.y)/2},distance(a,d),vertical);
    const matches=(p,q)=>distance(first,p)<0.001&&distance(last,q)<0.001;
    return matches(span.a,span.b)||matches(span.b,span.a)?(vertical?'y':'x'):null;
  }catch{return null;}
}

// In host-wall coordinates, independently find the closest alignment on each
// axis. Only pointer gestures call this. A match is never a tape measurement.
export function snapPlacement(walls,objects,f,tolerance,wallTolerance=tolerance){
  const host=walls[f.wall],opening=gapTypes.has(f.kind),side=f.side??1;
  const unchanged={feature:f,guides:[]};
  if(!host||host.rise||f.rotation%90||f.outline||!(tolerance>0)||!Number.isFinite(f.span))return unchanged;
  const theta=host.angle*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const local=p=>{
    const x=p.x-host.start.x,y=p.y-host.start.y;
    return [x*c+y*s,(y*c-x*s)*side];
  };
  const wallsHere=walls.map(w=>[local(w.start),local(w.end)]);
  const bounds=points=>[0,1].map(axis=>{
    const coords=points.map(p=>p[axis]);
    return [Math.min(...coords),Math.max(...coords)];
  });
  const extents=bounds(wallsHere.flat());
  const boxes=[];
  for(const other of objects){
    const w=walls[other.wall];
    if(!w||other===f||other.outline?.some(p=>p.rise))continue;
    const slot=gapTypes.has(other.kind);
    if(opening&&(!slot||other.wall!==f.wall))continue;
    const pts=(slot?[along(w,other.run),along(w,other.run+other.span)]:footprint(w,other)).map(local);
    if(!pts.every((p,i)=>{const q=pts[(i+1)%pts.length];return Math.min(Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]))<1e-6;}))continue;
    boxes.push(bounds(pts));
  }
  // Rotating across a wall changes which corner is the stored origin.
  // Move the visible edges, then translate the original footprint intact.
  const box=f.rotation&&!opening?bounds(footprint(host,f).map(local)):null;
  const size=box?box.map(([lo,hi])=>hi-lo):[f.span,opening?0:f.width];
  const pos=box?box.map(([lo])=>lo):[f.run,opening?0:f.gap],guides=[];
  const initial=pos.slice();
  for(const axis of [0,1]){
    if(axis===0?f.fitWall:opening)continue;
    const cross=1-axis,len=size[axis],start=pos[axis],mid=pos[cross]+size[cross]/2;
    if(!Number.isFinite(start+len+mid))continue;
    let best;
    function offer(value,mark,source,label,wall=false){
      if(box&&!wall)return;
      if(Math.abs(value)<1e-7)value=0;
      if(axis===0&&Math.abs(value+len-host.length)<1e-7)value=host.length-len;
      const delta=Math.abs(start-value);
      if(value<0||axis===0&&value+len>host.length+1e-7||!(delta<=(wall?wallTolerance:tolerance))||best&&best.delta<=delta+1e-7)return;
      if(opening&&boxes.some(b=>value<b[0][1]-1e-7&&value+len>b[0][0]+1e-7))return;
      best={value,mark,source,label,delta};
    }
    if(axis===0){
      offer(0,0,0,'Wall start',true);
      offer(host.length-len,host.length,0,'Wall end',true);
      offer((host.length-len)/2,host.length/2,0,'Wall centre');
    }else offer(0,0,mid,'Flush with wall',true);
    const intervals=[];
    for(const [i,[a,b]] of wallsHere.entries()){
      if(walls[i].rise||Math.abs(a[axis]-b[axis])>1e-6||
         mid<Math.min(a[cross],b[cross])-1e-6||mid>Math.max(a[cross],b[cross])+1e-6)continue;
      const edge=a[axis];
      intervals.push(edge);
      for(const adjust of [0,len])offer(edge-adjust,edge,mid,'Wall edge',true);
    }
    // Centre within the actual local bay, including stepped rooms.
    if(!opening){
      const centre=start+len/2;
      const left=Math.max(...intervals.filter(n=>n<=centre)),right=Math.min(...intervals.filter(n=>n>=centre));
      if(right-left>=len&&Number.isFinite(right-left))offer((left+right-len)/2,(left+right)/2,mid,'Between walls');
    }
    let before=-Infinity,after=Infinity;
    for(const box of boxes){
      const [lo,hi]=box[axis],[a,b]=box[cross],source=(a+b)/2;
      if(!opening){
        offer((lo+hi-len)/2,(lo+hi)/2,source,'Aligned centres');
        for(const edge of [lo,hi])for(const adjust of [0,len])offer(edge-adjust,edge,source,'Aligned edges');
      }
      if(a>pos[cross]+size[cross]||b<pos[cross])continue;
      if(hi<=start+tolerance)before=Math.max(before,hi);
      if(lo>=start+len-tolerance)after=Math.min(after,lo);
    }
    if(after-before>=len&&Number.isFinite(after-before))offer((before+after-len)/2,(before+after)/2,mid,'Equal gaps');
    if(!best)continue;
    pos[axis]=best.value;
    const point=v=>axis===0?along(host,best.mark,v*side):along(host,v,best.mark*side);
    const [min,max]=extents[cross];
    guides.push({a:point(Math.min(min,best.source)),b:point(Math.max(max,mid)),label:best.label});
  }
  if(!guides.length)return unchanged;
  const clean=n=>Math.abs(n)<1e-7?0:n;
  const feature={...f,run:box?clean(f.run+pos[0]-initial[0]):pos[0]};
  if(!opening)feature.gap=box?clean(f.gap+pos[1]-initial[1]):pos[1];
  try{addFeature(walls,objects,feature);}catch{return unchanged;}
  // Do not introduce an overhang when aligning near a recess or angled wall.
  if(!opening&&obstacleClearances(walls,objects,feature).fit?.outside)return unchanged;
  return {feature,guides};
}

// Canvas strokes choose heading only. Rebuild from the measured edge gaps,
// including the previous leg when a newly drawn turn changes its end face.
export function drawnRoute(base,legs,walls){
  if(!legs.length)return [];
  const wall=walls[base.wall],first=legs[0],sections=[];
  if(!wall||!positive(base.route.width))throw Error('Check the starting wall and width.');
  for(const [i,leg] of legs.entries()){
    if(![0,90,180,270].includes(leg.angle))throw Error('Choose a horizontal or vertical direction.');
    if(leg.toWall&&i!==legs.length-1)throw Error('Undo the wall connection before drawing further.');
    if(!leg.toWall&&!positive(leg.value))throw Error('Enter the measured distance.');
    if(!i)continue;
    const delta=(leg.angle-legs[i-1].angle+360)%360;
    if(delta===180)throw Error('That goes back over the same run. Undo or turn to the side.');
    if(delta)sections.push({uid:leg.bendUid??leg.uid+'-turn',turn:delta===90?1:-1,corner:true});
    sections.push({uid:leg.uid,turn:0,value:leg.value,toWall:leg.toWall});
  }
  const chain=routeChain({...base,uid:first.uid,route:{...base.route,turn:0,angle:first.angle-wall.angle,
    length:first.value,edgeTape:true,...(first.toWall?{toWall:true}:{})}},sections,walls);
  // An automatic elbow does not need an independent tape reading.
  const rough=new Set(legs.filter(l=>l.sketch&&!l.toWall).map(l=>l.uid));
  for(const item of chain)if(rough.has(item.uid))item.approximate=true;
  return chain;
}

// Reopen a single measured path using its original tape readings. Replaying
// the angles lets the bend solver trim the old end and the new run together.
export function measuredPath(objects,selected,walls){
  if(!selected?.uid||!selected.route)return null;
  const children=new Map(),byId=new Map();
  for(const o of objects){
    if(!o.route)continue;
    byId.set(o.uid,o);
    const id=o.route.parent;
    if(id)children.set(id,children.has(id)?null:o);
  }
  let root=byId.get(selected.uid);
  for(let i=0;root?.route.parent;i++){
    if(i>=byId.size)return null;
    root=byId.get(root.route.parent);
  }
  if(!root||!walls[root.wall])return null;
  const legs=[],items=new Map();
  let bendUid,last;
  for(let item=root;item;item=children.get(item.uid)){
    const r=item.route;
    if(items.has(item.uid)||children.get(item.uid)===null||r.station!=null||r.endWidth!=null||
       r.width!==root.route.width||r.toWall||item.sprinklers?.length||item.outlets?.length||
       item.wall!==root.wall||item.kind!==root.kind||r.parent&&r.relativeAngle!==0)return null;
    items.set(item.uid,item);
    if(r.turn){
      if(!r.autoBend||!r.cornerBend||!last||bendUid)return null;
      bendUid=item.uid;
      continue;
    }
    const degrees=walls[item.wall].angle+r.angle,quarter=Math.round(degrees/90);
    const value=routeTapeLength(r);
    if(!r.edgeTape||Math.abs(degrees-quarter*90)>1e-6||!positive(value))return null;
    const angle=(quarter%4+4)%4*90;
    if(last&&(last.angle!==angle)!==!!bendUid)return null;
    last={angle,value,uid:item.uid,...(bendUid?{bendUid}:{})};
    legs.push(last);
    bendUid=null;
  }
  if(!last||bendUid||!items.has(selected.uid))return null;
  return {root,items,legs,end:items.get(last.uid)};
}

// Never share a reading across branches, measured levels or slab changes.
export function routeHeightGroups(objects){
  const groups=new Map(),children=new Map(),missing=new Map();
  for(const o of objects){
    if(!o.route||!o.uid)continue;
    if(o.route.parent){
      const siblings=children.get(o.route.parent)??[];
      siblings.push(o);children.set(o.route.parent,siblings);
    }
    if(o.heightReading==null&&o.drop==null&&o.underside==null&&!o.roomLevel&&!o.upperLevel)missing.set(o.uid,o);
  }
  const parentOf=o=>{
    const p=missing.get(o.route.parent);
    return p&&children.get(p.uid)?.length===1&&o.route.station==null&&p.kind===o.kind&&
      (p.localSlab??null)===(o.localSlab??null)&&(p.slabArea??null)===(o.slabArea??null)?p:null;
  };
  for(const start of missing.values()){
    if(parentOf(start))continue;
    const group=[];
    let o=start;
    while(o&&!groups.has(o)){
      group.push(o);groups.set(o,group);
      const next=children.get(o.uid)?.[0];
      o=next&&missing.has(next.uid)&&parentOf(next)===o?next:null;
    }
  }
  return groups;
}

// A swipe chooses a direction. Only its projection along that direction
// controls the end of the run, even when the finger is off the centreline.
export function snapDrawnEnd(base,legs,walls,pointer,tolerance){
  if(!(tolerance>0)||!legs.length)return null;
  const leg={...legs.at(-1),toWall:true,value:null};
  try{
    // Use the same full-width wall stop and bend allowances as a saved route.
    const last=drawnRoute(base,[...legs.slice(0,-1),leg],walls).at(-1);
    const p=routePoint(last.route,routeLength(last.route));
    const stop=along(walls[last.wall],p.x,p.y);
    const axis=leg.angle%180?'y':'x';
    if(Math.abs(pointer[axis]-stop[axis])<=tolerance)return leg;
    // At a slope the pointer can be on the wall at the centre of the pipe
    // while the nearer corner of the square end touches the wall first.
    const cross=axis==='x'?'y':'x',half=last.route.width/2;
    if(Math.abs(pointer[cross]-stop[cross])>half+tolerance)return null;
    return walls.some(w=>!w.rise&&Math.abs(w.start[axis]-w.end[axis])>.001&&
      distance(closestFacePoint(w,pointer),pointer)<=tolerance&&
      [-half,half].some(d=>{
        const corner={...stop,[cross]:stop[cross]+d};
        return distance(closestFacePoint(w,corner),corner)<1e-6;
      }))?leg:null;
  }catch{
    // No flush face available. Let the user enter a measured run instead.
    return null;
  }
}

// Create the whole measured chain in memory. Child positions, tangent and arc
// geometry come from the same solver used for later edits and file reloads.
export function routeChain(first,sections,walls) {
  const chain=[{...first,route:{...first.route}}];
  const edges=first.route.edgeTape===true;
  if(edges&&sections[0]?.corner){
    if(!positive(first.route.length))throw Error('Enter the gap to the first edge.');
    chain[0].route.length+=edgeAllowance(first.route.width,2);
  }
  for(const [i,section] of sections.entries()){
    const {uid,turn,level,toWall,corner}=section;
    const parent=chain.at(-1);
    if(!toWall&&!corner&&!positive(section.value))throw Error('Section '+(chain.length+1)+' needs a positive '+(turn?'inside radius.':edges?'gap or length.':'length.'));
    const width=parent.route.endWidth??parent.route.width;
    const sides=(parent.route.cornerBend?1:0)+(sections[i+1]?.corner?2:0);
    const value=edges&&!turn?section.value+edgeAllowance(width,sides):section.value;
    const next={type:'feature',kind:first.kind,uid,wall:first.wall,positionSource:'connected section',
      approximate:first.approximate,route:{parent:parent.uid,relativeAngle:0,station:null,
        width,turn,length:turn?null:value,radius:turn?value:null,unknownBend:false}};
    if(edges&&!turn)next.route.edgeTape=true;
    if(corner){
      if(!turn||parent.route.turn||parent.route.toWall)throw Error('Start with a straight run before turning.');
      parent.route.cornerLength=parent.route.length;
      next.route.cornerBend=true;
      next.route.autoBend=value==null;
      next.route.radius=value==null?width/2:value-width/2;
    }else if(parent.route.cornerBend)next.route.cornerLength=value;
    if(toWall)next.route.toWall=true;
    if(first.kind==='Duct')Object.assign(next,{section:first.section,depth:first.section==='round'?width:first.depth,localSlab:first.localSlab});
    if(first.localSlab!=null)next.localSlab=first.localSlab;
    if(first.slabArea)next.slabArea=first.slabArea;
    const from=parent.heightReading;
    if(level!=null&&(!from||!Number.isFinite(level)||level<0||from.from==='floor'&&level===0))
      throw Error('Set the starting height and check the new reading at section '+(chain.length+1)+'.');
    if(from)next.heightReading={...from,mm:level??from.mm};
    next.drop=next.heightReading?.from==='slab'?next.heightReading.mm:null;
    chain.push(next);
  }
  return rebuildRoutes(chain,walls);
}

// A drawn pipe can touch a sloping wall at its nearest edge. Other callers
// still require a flush end. Never extend the far corner through the wall.
export function remainingRun(walls,host,r,allowSlope=false){
  if(r.turn||r.endWidth!=null)throw Error('Use a constant-width straight section to reach a wall.');
  const start=along(host,r.start.x,r.start.y);
  const angle=((host.angle+r.angle)%360+360)%360;
  if(Math.abs(angle/90-Math.round(angle/90))>1e-8)throw Error('Measure the length for a tilted run.');
  const dir=Math.round(angle/90)%4,vertical=dir%2===1;
  const axis=vertical?'y':'x',sign=dir>=2?-1:1;
  const point={...start,[axis]:start[axis]+sign*.001};
  if(!positive(r.width)||!walls.length||distance(walls[0].start,walls.at(-1).end)>1e-6)
    throw Error('Close the boundary and check the run width.');
  // Only the wall ahead must be square. A slope or recess behind the start
  // does not change how far this section runs.
  const target=faceGuides(walls,{points:[point]}).find(g=>g.side===['Right','Bottom','Left','Top'][dir]);
  const face=walls[target?.wall],far=target?.end;
  if(!face||!far||!(target.mm>0))throw Error('Check the start and direction inside the room.');
  let stop=far;
  if(Math.abs(face.start[axis]-face.end[axis])>.001){
    const cross=vertical?'x':'y',span=face.end[cross]-face.start[cross];
    if(!allowSlope||face.rise||Math.abs(span)<r.width-1e-6||
       Math.min(Math.abs(far[cross]-face.start[cross]),Math.abs(far[cross]-face.end[cross]))<r.width/2-1e-6)
      throw Error('This run meets a step or tilted face. Check the start and end.');
    const slope=(face.end[axis]-face.start[axis])/span;
    stop={...far,[axis]:far[axis]-sign*Math.abs(slope)*r.width/2};
  }
  const length=(stop[axis]-start[axis])*sign;
  if(length<=.001||!onFace(face,far,r.width)||!fitsRun(walls,start,stop,r.width))
    throw Error('This run meets a step or tilted face. Check the start and end.');
  return length;
}

// Only straight, axis-aligned faces can serve as a flush stop. Do not use
// the bounding box of a bend, circle or skewed object as a measured edge.
function flatBounds(walls,f){
  if(!f || f.kind==='WallFace'||gapTypes.has(f.kind)||roundKinds.has(f.kind)||
    f.shape==='round'||f.outline?.some(p=>p.rise))return null;
  const points=footprint(walls[f.wall],f);
  if(points.length!==4||points.some((p,i)=>{
    const q=points[(i+1)%4];
    return Math.min(Math.abs(p.x-q.x),Math.abs(p.y-q.y))>1e-6;
  }))return null;
  return Object.fromEntries(['x','y'].map(k=>[k,[Math.min(...points.map(p=>p[k])),Math.max(...points.map(p=>p[k]))]]));
}

// Gap is measured on the same centreline as the current wall dimension.
export function nearestFace(walls,objects,g,original){
  if(!g?.end||g.mm<0)return null;
  return faceLookup(walls,objects)(g,original);
}

// Share the measured edges only within one render. A subsequent edit, hidden
// layer or room switch must never reuse a previous set of obstacle positions.
export function faceLookup(walls,objects){
  const bounds=objects.map(f=>flatBounds(walls,f));
  // The route moves as one piece. No part of it can be a stationary reference.
  const parents=new Map(objects.filter(o=>o.route).map(o=>[o.uid,o.route.parent]));
  const root=o=>{
    let id=o?.uid;
    for(let n=0;parents.get(id)&&n<parents.size;n++)id=parents.get(id);
    return id;
  };
  return (g,original)=>{
    if(!g?.end||g.mm<0)return null;
    const moving=original?.route&&root(original);
    const horizontal=['Left','Right'].includes(g.side),axis=horizontal?'x':'y',other=horizontal?'y':'x';
    const forward=['Right','Bottom'].includes(g.side);
    let best=null;
    for(const [index,f] of objects.entries()){
      if(f===original||moving&&f.route&&root(f)===moving)continue;
      const box=bounds[index];
      if(!box||box[other][0]>g.start[other]+1e-6||box[other][1]<g.start[other]-1e-6)continue;
      const coord=box[axis][forward?0:1];
      const mm=(coord-g.start[axis])*(forward?1:-1);
      if(mm< -1e-6||mm>=g.mm-1e-6||best&&mm>=best.mm)continue;
      best={index,object:f,mm:Math.max(0,mm),end:{...g.start,[axis]:coord}};
    }
    return best;
  };
}

export function wallEquivalent(wallGap,target,requested){
  if(!target||!Number.isFinite(requested)||requested<0)throw Error('Check the object and the gap.');
  return wallGap.mm-target.mm+requested;
}

// Only snap to the face the surveyor actually pointed at. Objects crossing
// the run in plan can be at a completely different height.
export function compatibleFace(kind,target){
  if(!target||target.kind==='WallFace')return false;
  const structural=['Beam','Girder','Partition','Column'];
  if(structural.includes(kind))return structural.includes(target.kind);
  if(kind===target.kind)return true;
  return [kind,target.kind].every(k=>['ACPipe','Duct','AC','Grille'].includes(k));
}

// A wall-to-wall run can touch the side of a parallel object. Use the
// real face only where the placement point lies alongside it.
export function adjacentSpan(walls,objects,kind,point,width,vertical,tolerance){
  if(!(width>0&&tolerance>0))return null;
  const axis=vertical?'x':'y',cross=vertical?'y':'x';
  const candidates=[];
  for(const object of objects){
    if(!compatibleFace(kind,object))continue;
    const box=flatBounds(walls,object);
    if(!box||point[cross]<box[cross][0]||point[cross]>box[cross][1])continue;
    for(const side of [-1,1]){
      const at=box[axis][side<0?0:1]+side*width/2;
      const delta=Math.abs(point[axis]-at);
      if(delta<=tolerance)candidates.push({at,delta,object});
    }
  }
  for(const {at,object} of candidates.sort((a,b)=>a.delta-b.delta)){
    try{return {...beamSpan(walls,{x:point.x,y:point.y,[axis]:at},width,vertical),touching:object};}
    catch{/* A step may interrupt the span at this position. */}
  }
  return null;
}

export function serviceStart(walls,objects,kind,width,point,angle,tolerance){
  if(!(tolerance>0))return null;
  const axis=angle%180?'y':'x',other=axis==='x'?'y':'x',dir=angle>=180?-1:1;
  let best=null;
  for(const object of objects){
    if(!compatibleFace(kind,object))continue;
    const box=flatBounds(walls,object);
    if(!box)continue;
    const [lo,hi]=box[other];
    if(hi-lo<width-1e-6)continue;
    const pos=Math.max(lo+width/2,Math.min(hi-width/2,point[other]));
    const start={[axis]:box[axis][dir===1?1:0],[other]:pos};
    const d=distance(start,point);
    if(d<=tolerance&&(!best||d<best.d))best={object,start,d};
  }
  return best;
}

export function snapObjectEnd(walls,objects,kind,width,from,pointer,angle,tolerance){
  if(!(tolerance>0&&width>0)||angle%90)return null;
  const axis=angle%180?'y':'x',across=axis==='x'?'y':'x',sign=angle>=180?-1:1;
  let best=null;
  for(const object of objects){
    if(!compatibleFace(kind,object))continue;
    const box=flatBounds(walls,object);
    if(!box)continue;
    const [lo,hi]=box[across],at=from[across];
    if(at-width/2<lo-1e-5||at+width/2>hi+1e-5||
       pointer[across]<lo-tolerance||pointer[across]>hi+tolerance)continue;
    const coord=box[axis][sign>0?0:1],delta=Math.abs(pointer[axis]-coord);
    if((coord-from[axis])*sign<.01||delta>tolerance||best&&best.delta<=delta)continue;
    const end={[axis]:coord,[across]:at};
    if(!fitsRun(walls,from,end,width))continue;
    best={object,end,delta};
  }
  return best;
}

// A finger cannot reliably hit the exact centre of a narrow pipe. Only
// align an unmeasured first stroke. Never shift a typed offset or a bend.
export function alignServiceStroke(walls,objects,kind,width,start,end,angle,tolerance){
  const face=serviceStart(walls,objects,kind,width,end,(angle+180)%360,tolerance);
  if(!face||face.object.kind!==kind||!routeKinds.has(kind))return null;
  const box=flatBounds(walls,face.object),cross=angle%180?'x':'y';
  if(Math.abs(box[cross][1]-box[cross][0]-width)>.001||
    Math.abs(start[cross]-face.start[cross])>tolerance)return null;
  const aligned={...start,[cross]:face.start[cross]};
  const hit=snapObjectEnd(walls,[face.object],kind,width,aligned,end,angle,tolerance);
  return hit?{start:aligned,object:face.object}:null;
}

export function snapSiteRun(walls,objects,kind,start,end,width,tolerance){
  const result=snapRunEnds(walls,start,end,width,tolerance);
  const contacts=[];
  if(!tolerance||!width||!objects.length)return {...result,contacts};
  const {a,b}=result,dx=b.x-a.x,dy=b.y-a.y;
  if(Math.min(Math.abs(dx),Math.abs(dy))>Math.max(tolerance,distance(a,b)*.05))return {...result,contacts};
  const angle=wallDirection(dx,dy,true).angle;
  // On a zoomed-out phone one finger can cover both a column and the
  // wall behind it. Compare both faces against the original touch.
  const axis=angle%180?'y':'x';
  const wallAt=p=>result.attached.find(i=>onFace(walls[i],p,width));
  const choose=(from,at,touch,direction)=>{
    const hit=snapObjectEnd(walls,objects,kind,width,from,touch,direction,tolerance);
    if(!hit||wallAt(at)!=null&&hit.delta>=Math.abs(touch[axis]-at[axis]))return null;
    return hit;
  };
  const stop=choose(a,b,end,angle);
  const first=choose(stop?.end??b,a,start,(angle+180)%360);
  if(first)contacts.push(first.object);
  if(stop)contacts.push(stop.object);
  const attached=result.attached.filter(i=>!(first&&wallAt(a)===i||stop&&wallAt(b)===i));
  return {a:first?.end??a,b:stop?.end??b,attached,contacts};
}

// Snap a tape reading, preserving the take-up at the tangent of the last bend.
export function snapServiceEnd(base,legs,walls,objects,pointer,tolerance){
  if(!tolerance||!legs.length)return null;
  const last=legs.at(-1),angle=last.angle,width=base.route.width;
  const wall=snapDrawnEnd(base,legs,walls,pointer,tolerance);
  if(!objects.length)return wall;
  try{
    const probe={...last,value:width*2,toWall:false};
    const item=drawnRoute(base,[...legs.slice(0,-1),probe],walls).at(-1),r=item.route;
    const host=walls[item.wall],start=along(host,r.start.x,r.start.y);
    const hit=snapObjectEnd(walls,objects,base.kind,width,start,pointer,angle,tolerance);
    if(!hit)return wall;
    if(wall){
      const axis=angle%180?'y':'x';
      const flush=drawnRoute(base,[...legs.slice(0,-1),wall],walls).at(-1).route;
      const end=routePoint(flush,routeLength(flush));
      if(Math.abs(pointer[axis]-along(host,end.x,end.y)[axis])<=hit.delta)return wall;
    }
    const value=routeTapeLength(r)+distance(start,hit.end)-r.length;
    if(!positive(value))return wall;
    const leg={...last,value,toWall:false,contact:hit.object,stop:hit.end};
    const solved=drawnRoute(base,[...legs.slice(0,-1),leg],walls).at(-1).route;
    const tip=routePoint(solved,routeLength(solved));
    return distance(along(host,tip.x,tip.y),hit.end)<.001?leg:wall;
  }catch{return wall;}
}

export function inheritServiceHeight(f,contacts){
  if(!routeKinds.has(f.kind)||f.heightReading||f.drop!=null)return f;
  const matching=contacts.filter(o=>o?.kind===f.kind);
  const readings=matching.map(o=>o.heightReading??(o.drop!=null?{from:'slab',mm:o.drop}:null)).filter(Boolean);
  const r=readings[0];
  if(!r||r.from==='beam'||r.from==='sunken'||readings.some(h=>h.from!==r.from||h.mm!==r.mm))return f;
  if(r.from==='slab'&&matching.some(o=>(o.localSlab??null)!==(f.localSlab??null)))return f;
  return {...f,heightReading:{...r},drop:r.from==='slab'?r.mm:null,
    ...(matching.some(o=>o.approximate)?{approximate:true}:{})};
}

export function editableSurveyGap(walls,f,side){
  if(!f?.outline||f.wholeCeiling)return false;
  const axis=savedBeamAxis(walls,f);
  const horizontal=side==='Left'||side==='Right';
  if(f.route?.toWall){
    const direction=(walls[f.wall].angle+f.route.angle)*Math.PI/180;
    if(Math.abs(horizontal?Math.cos(direction):Math.sin(direction))>.999999)return false;
  }
  return !axis||horizontal===(axis==='y');
}

// Move a saved outline, or the entire linked route from its root. A wall
// span is re-cut at the new offset so steps retain their actual geometry.
export function editSurveyGap(walls,objects,f,side,mm){
  if(!objects.includes(f)||!editableSurveyGap(walls,f,side)||!Number.isFinite(mm)||mm<0)
    throw Error('Choose a free edge and enter a positive gap or zero.');
  const gap=o=>obstacleClearances(walls,objects,o,f).gaps.find(g=>g.side===side);
  const g=gap(f);
  if(!g?.end)throw Error('No wall for this gap.');
  const horizontal=side==='Left'||side==='Right';
  const delta=(mm-g.mm)*(['Top','Left'].includes(side)?1:-1);
  const dx=horizontal?delta:0,dy=horizontal?0:delta;
  const axis=savedBeamAxis(walls,f);
  let root=f;
  const members=new Set();
  if(f.route){
    const byId=new Map(objects.filter(o=>o.uid).map(o=>[o.uid,o]));
    while(root?.route?.parent){
      if(members.has(root))throw Error('Check this route connection.');
      members.add(root);root=byId.get(root.route.parent);
    }
    if(!root?.route)throw Error('Missing route start.');
    members.clear();
    const visit=o=>{
      if(members.has(o))return;
      members.add(o);
      for(const child of objects)if(child.route?.parent===o.uid)visit(child);
    };
    visit(root);
  }else members.add(f);
  const host=walls[root.wall];
  let moved=shiftFootprint(root,host,dx,dy);
  if(axis){
    const points=footprint(host,moved),vertical=axis==='y';
    const centre={x:(points[0].x+points[2].x)/2,y:(points[0].y+points[2].y)/2};
    const span=beamSpan(walls,centre,distance(points[0],points[3]),vertical);
    const coord=axis==='x'?'x':'y';
    const inc=points[1][coord]>points[0][coord];
    const outline=points.map((p,i)=>{
      const stop=(i===0||i===3)===inc?span.a:span.b;
      const d=stop[coord]-p[coord],t=host.angle*Math.PI/180;
      return {x:moved.outline[i].x+d*(vertical?Math.sin(t):Math.cos(t)),
        y:moved.outline[i].y+d*(vertical?Math.cos(t):-Math.sin(t))};
    });
    moved={...moved,outline,...outlineBounds(outline),positionSource:'measured offsets'};
  }
  const next=rebuildRoutes(objects.map(o=>o===root?moved:o),walls);
  for(const member of members){
    const o=next[objects.indexOf(member)];
    addFeature(walls,next.filter(q=>q!==o),o);
    if(obstacleClearances(walls,next,o).fit?.outside)throw Error('That gap takes part of the drawing outside the room.');
  }
  const after=gap(next[objects.indexOf(f)]);
  if(!after?.end||after.wall!==g.wall||Math.abs(after.mm-mm)>.005)
    throw Error('This end is attached or the wall changes here. Choose another gap.');
  return next;
}

export function routeStop(walls,objects,host,r){
  const limit=remainingRun(walls,host,r);
  const start=along(host,r.start.x,r.start.y);
  const dir=((Math.round((host.angle+r.angle)/90)%4)+4)%4;
  const axis=dir%2?'y':'x',other=dir%2?'x':'y',sign=dir>=2?-1:1;
  let best=null;
  for(const [index,f] of objects.entries()){
    const box=flatBounds(walls,f);
    if(!box||box[other][0]>start[other]-r.width/2+1e-6||box[other][1]<start[other]+r.width/2-1e-6)continue;
    const mm=sign*(box[axis][sign===1?0:1]-start[axis]);
    if(mm>.001&&mm<limit-.001&&(!best||mm<best.mm))best={object:f,index,mm};
  }
  if(!best)throw Error('No flat object face spans the whole end before the wall.');
  return best;
}

export function nearbyEnds(walls,objects,point,tolerance){
  const hits=[];
  for(const [index,f] of objects.entries()){
    if(!f.route||f.route.toWall||objects.some(o=>o.route?.parent===f.uid&&o.route.station==null))continue;
    const end=routePoint(f.route,routeLength(f.route));
    const d=distance(point,along(walls[f.wall],end.x,end.y));
    if(d<=tolerance)hits.push({f,index,d});
  }
  return hits.sort((a,b)=>a.d-b.d);
}

export function slabAreas(objects){
  const areas=new Map();
  for(const o of objects){
    if(o.slabArea==null)continue;
    if(typeof o.slabArea!=='string'||!o.slabArea.trim()||o.slabArea.length>48||!positive(o.localSlab))
      throw Error('Check the slab area name and height.');
    const current=areas.get(o.slabArea);
    if(current&&current.mm!==o.localSlab)throw Error('Objects in the same slab area have different heights.');
    if(current)current.count++;
    else areas.set(o.slabArea,{mm:o.localSlab,count:1});
  }
  return areas;
}

export function resizeArea(actions,name,mm){
  if(!positive(mm))throw Error('Enter a positive floor to slab height.');
  return actions.map(o=>o.type==='feature'&&o.slabArea===name?{...o,localSlab:mm}:o);
}

// Outlets are measured from a straight duct's actual edges. Keep only the
// measured end and offset so edits to the duct cannot leave a stale world point.
export function ductFrame(walls,duct){
  return duct?.kind==='Duct'?straightFrame(walls,duct):null;
}
export function straightFrame(walls,duct){
  if(!duct||!walls[duct.wall]||duct.route?.turn||duct.outline?.some(p=>p.rise))return null;
  const pts=footprint(walls[duct.wall],duct.mitres?{...duct,mitres:undefined}:duct);
  if(pts.length!==4)return null;
  const [a,b,c,d]=pts,L=distance(a,b),W=distance(a,d);
  if(!(L>0&&W>0))return null;
  const ux=(b.x-a.x)/L,uy=(b.y-a.y)/L,vx=(d.x-a.x)/W,vy=(d.y-a.y)/W;
  const at=(x,y)=>({x:a.x+x*ux+y*vx,y:a.y+x*uy+y*vy});
  if(Math.abs(ux*vx+uy*vy)>1e-7||distance(c,at(L,W))>1e-5)return null;
  const project=p=>({x:(p.x-a.x)*ux+(p.y-a.y)*uy,y:(p.x-a.x)*vx+(p.y-a.y)*vy});
  const direction=(x,y)=>Math.abs(x)>=Math.abs(y)?(x>0?'Right':'Left'):(y>0?'Bottom':'Top');
  return {L,W,at,project,start:direction(-ux,-uy),end:direction(ux,uy),a:direction(-vx,-vy),b:direction(vx,vy)};
}
export function outletBox(frame,o){
  const {L,W,at}=frame;
  const x=o.fromEnd?L-o.length-o.offset:o.offset;
  const y=o.face==='a'?-o.depth:o.face==='b'?W:o.across??(W-o.depth)/2;
  const right=x+o.length,bottom=y+o.depth;
  const points=[at(x,y),at(right,y),at(right,bottom),at(x,bottom)];
  const slats=[1/3,2/3].map(t=>[at(x+o.length*.1,y+t*o.depth),at(right-o.length*.1,y+t*o.depth)]);
  return {x,y,right,bottom,points,slats,endGap:L-right};
}
export function validateOutlets(walls,f){
  if(f.outlets===undefined)return;
  if(!Array.isArray(f.outlets))throw Error('Invalid outlet list.');
  if(!f.outlets.length)return;
  const frame=ductFrame(walls,f);
  if(!frame)throw Error('Choose a straight, constant-width duct section between bends.');
  const boxes=[],eps=1e-6;
  for(const o of f.outlets){
    if(!['a','b','bottom'].includes(o?.face)||![o.length,o.depth,o.offset,o.drop].every(Number.isFinite)||
       o.length<=0||o.depth<=0||o.offset<0||o.drop<0||typeof o.fromEnd!=='boolean'||typeof o.checked!=='boolean'||
       (o.across!=null&&(!Number.isFinite(o.across)||o.across<0))||
       (o.face!=='bottom'&&(o.across!=null||o.drop!==0)))throw Error('Check outlet size, position and drop.');
    const b=outletBox(frame,o);
    if(b.x < -eps || b.endGap < -eps)throw Error('Outlet extends past the duct end. Reduce the gap or length.');
    if(o.face==='bottom'&&(b.y < -eps||b.bottom>frame.W+eps))throw Error('Outlet must fit across the underside. Check width or side gap.');
    if(f.mitres){
      const [start,end]=f.mitres;
      const levels=o.face==='bottom'?[b.y,b.bottom]:[o.face==='a'?0:frame.W];
      for(const y of levels){
        const k=2*y/frame.W-1;
        if(b.x<start*k-eps||b.right>frame.L+end*k+eps)
          throw Error('Outlet crosses the angled end. Slide it farther along the duct.');
      }
    }
    if(boxes.some(a=>a.x<b.right-eps&&a.right>b.x+eps&&a.y<b.bottom-eps&&a.bottom>b.y+eps))
      throw Error('Outlets overlap. Slide apart or choose another face.');
    boxes.push(b);
  }
}
export function outletIssue(walls,objects,slab,host,o){
  const frame=ductFrame(walls,host);
  if(!frame)return 'Choose a straight duct section.';
  const h=bottomHeight(host,slab,objects);
  if(h!=null&&h-o.drop<=0)return 'Outlet bottom must be above the floor. Check the drop.';
  const fit=boundaryFit(walls,{points:outletBox(frame,o).points});
  if(fit?.outside)return 'Outside W'+(fit.beyond+1)+' by '+Number(fit.outside.toFixed(2))+' mm. Check the duct or outlet.';
  return '';
}

// A plan symbol locates the measured centre. Its drawn size is never a head
// diameter or an assumed fire clearance. Offset is pipe edge to head centre.
export const headNames={pendent:'Pendent',upright:'Upright',sidewall:'Sidewall',recessed:'Recessed',concealed:'Concealed'};
// A diagonal pipe cut flush to a wall has sloping end faces. Sprinkler
// stations follow the centreline between the midpoints of those cuts.
export function sprinklerFrame(walls,f){
  if(!f.edgePipe)return straightFrame(walls,f);
  if(f.outline?.length!==4)return null;
  const [a,b,c,d]=f.outline;
  const {diameter,side}=edgePipeSize(f),scale=side*diameter/(2*distance(a,b));
  const nx=(a.y-b.y)*scale,ny=(b.x-a.x)*scale;
  const edge=(p,q,sign)=>({x:(p.x+q.x)/2+sign*nx,y:(p.y+q.y)/2+sign*ny});
  const outline=[edge(a,d,-1),edge(b,c,-1),edge(b,c,1),edge(a,d,1)];
  return straightFrame(walls,{...f,outline});
}
export function sprinklerMark(walls,f,h){
  const pipe=['FirePipe','Beam'].includes(f.kind),w=walls[f.wall];
  if(!w)return null;
  let p,base=null,frame=null,station=null;
  if(pipe){
    frame=sprinklerFrame(walls,f);
    if(!frame)return null;
    station=h.fromEnd?frame.L-h.station:h.station;
    const y=h.branch===1?frame.W+h.offset:h.branch===-1?-h.offset:frame.W/2;
    p=frame.at(station,y);
    if(h.branch&&h.offset>0)base=frame.at(station,h.branch===1?frame.W:0);
  }else{
    p=along(w,f.run,f.side*f.gap);
    if(h.type==='sidewall'&&f.gap>0)base=along(w,f.run);
  }
  const facing=h.type==='sidewall'?(pipe?
    Math.atan2(frame.at(0,h.facing).y-frame.at(0,0).y,frame.at(0,h.facing).x-frame.at(0,0).x)*180/Math.PI:
    w.angle+90*f.side*h.facing):null;
  return {p,frame,station,base,facing};
}
export function validateSprinklers(walls,f){
  if(f.sprinklers===undefined)return;
  const pipe=['FirePipe','Beam'].includes(f.kind);
  if(!Array.isArray(f.sprinklers)||!f.sprinklers.length||f.sprinklers.length>500||
    (!pipe&&(f.kind!=='Sprinkler'||f.sprinklers.length!==1||!f.pointOnly)))
    throw Error('Check sprinkler attachment.');
  const frame=pipe&&sprinklerFrame(walls,f);
  if(pipe&&!frame)throw Error('Attach heads to a straight, constant-width fire pipe section.');
  const seen=[];
  for(const h of f.sprinklers){
    if(!h||!Object.hasOwn(headNames,h.type)||typeof h.checked!=='boolean'||
       !(h.level===null||Number.isFinite(h.level)&&h.level>0)||
       ![1,-1].includes(h.facing)||![-1,0,1].includes(h.branch)||
       (h.branch?(!pipe||!Number.isFinite(h.offset)||h.offset<0):h.offset!==0))
      throw Error('Check sprinkler type, height and branch distance.');
    if(f.kind==='Beam'&&!(h.type==='sidewall'&&h.branch!==0||h.type==='pendent'&&!h.branch))
      throw Error('Choose a beam face for a side sprinkler or hang it below the beam.');
    if(!pipe&&h.type==='sidewall'&&!(Number.isFinite(f.gap)&&f.gap>=0))throw Error('Check the wall to sprinkler distance.');
    if(pipe&&(typeof h.fromEnd!=='boolean'||!Number.isFinite(h.station)||h.station<0||h.station>frame.L+1e-6))
      throw Error('A sprinkler is beyond this section. Check the distance from the section end.');
    const mark=sprinklerMark(walls,f,h);
    if(!mark)throw Error('Choose a sprinkler reference.');
    if(seen.some(m=>distance(m.p,mark.p)<.001&&m.level===h.level))
      throw Error('Two heads share this position and level. Move one along the section.');
    seen.push({...mark,level:h.level});
  }
}
export function sprinklerIssue(walls,f,h,slab){
  const mark=sprinklerMark(walls,f,h);
  if(!mark)return 'Choose a straight fire pipe section.';
  if(Number.isFinite(f.localSlab??slab)&&h.level>(f.localSlab??slab))return 'Height exceeds the slab. Check the floor reading.';
  if(walls.length>=3&&distance(walls[0].start,walls.at(-1).end)<1e-6){
    if(!containsPoint(walls,mark.p))return 'Sprinkler centre is outside the room.';
    if(mark.base&&boundaryFit(walls,{points:[mark.base,mark.p]}).outside)return 'Branch crosses the room boundary.';
  }
  return '';
}
export function sprinklerText(walls,f,h){
  const mark=sprinklerMark(walls,f,h);
  const mm=n=>Number(n.toFixed(3))+' mm';
  const mount=mark.frame?(h.fromEnd?mark.frame.end:mark.frame.start)+' end to centre '+mm(h.station)+
    (h.branch?' · '+(h.branch<0?mark.frame.a:mark.frame.b)+' edge to centre '+mm(h.offset):' · direct'):
    'W'+(f.wall+1)+' · '+mm(f.run)+' along · '+mm(f.gap)+' away';
  return headNames[h.type]+' sprinkler · '+mount+(mark.facing==null?'':' · facing '+Number(((mark.facing%360+360)%360).toFixed(1))+' deg clockwise from right')+
    (h.level==null?' · check height':' · '+(h.type==='upright'?'top':h.type==='concealed'?'plate':'bottom')+' '+mm(h.level)+' above floor')+(h.checked?'':' · check position')+(h.type==='pendent'?' · Classical only':'');
}

// Product-selection rule for the survey handoff. It does not authorize installation.
export function classicalOnly(objects){
  return objects.some(f=>f.sprinklers?.some(h=>h.type==='pendent'));
}

export function measuredBeamDrop(f,slab,objects=[]){
  const base=f.localSlab??slab;
  const value=resolveLevels(f,slab,objects);
  const mm=value.drop??(!f.heightReading?f.drop:null);
  return !value.heightConflict&&Number.isFinite(mm)&&mm>0&&(!Number.isFinite(base)||mm<base)?mm:null;
}
export function requireBeamDrop(f,slab,objects=[]){
  if(f.kind==='SunkenSlab'&&(!Number.isFinite(slab)||f.localSlab!=null||f.upperLevel!=null||
    f.heightReading?.from==='beam'||measuredBeamDrop(f,slab,objects)==null))
    throw Error('Measure the main slab height and enter a positive drop smaller than that height.');
  if(f.kind==='Beam'&&measuredBeamDrop(f,slab,objects)==null)
    throw Error('Enter a positive beam drop below the slab. Check the room height and any floor reading.');
}

// Keep older room files readable. Apply this check at entry and save, not
// while decoding a draft or constructing an incomplete drag preview.
// Every overhead item needs a level. Structural drops have their own checks.
const bottomKinds=new Set(Object.keys(catalogue).filter(kind=>
  !['Beam','SunkenSlab'].includes(kind)&&verticalFields(kind).some(([key])=>key==='drop')));
export const needsBottom=kind=>bottomKinds.has(kind);
// The bounding box of a diagonal run is not its outside diameter.
export function serviceDiameter(f){
  if(f.route)return f.route.width;
  if(f.edgePipe)return edgePipeSize(f).diameter;
  if(f.freeRun)return distance(f.outline[0],f.outline[3]);
  if(f.outline&&pipeKinds.has(f.kind))return f.pipeDiameter;
  return f.width;
}
// A plausibility prompt, not a minimum installation height. A check is
// tied to the resulting floor clearance, even when a parent level changes.
export const lowPipeMm=1000;
export function pipeHeightIssue(f,slab,objects=[]){
  if(!pipeKinds.has(f.kind))return '';
  const bottom=bottomHeight(f,slab,objects),base=f.localSlab??f.upperLevel??slab;
  if(!Number.isFinite(bottom))return 'missing';
  if(!positive(serviceDiameter(f))||bottom<=0||Number.isFinite(base)&&bottom+serviceDiameter(f)>base+1e-6||
    Number.isFinite(f.underside)&&Math.abs(f.underside-bottom)>.005||
    Number.isFinite(f.drop)&&Number.isFinite(base)&&Math.abs(base-bottom-f.drop)>.005)return 'invalid';
  const checked=f.heightReading?.confirmedBottomMm;
  return bottom<lowPipeMm&&!(Number.isFinite(checked)&&Math.abs(checked-bottom)<.005)?'low':'';
}
export function requireSiteMeasurements(f,slab,objects=[]){
  if(f.kind==='Sprinkler'&&f.sprinklers?.length){
    if(f.sprinklers.some(h=>!positive(h.level)||h.level>(f.localSlab??slab??Infinity)))
      throw Error('Check the sprinkler height above the floor.');
    return;
  }
  const reading=f.heightReading;
  if(reading&&(!['floor','slab','beam','sunken'].includes(reading.from)||!Number.isFinite(reading.mm)||reading.mm<0))
    throw Error('Check the height and where you measured from.');
  if(f.kind==='Ceiling'&&!['level','exclude'].includes(f.ceilingRole))throw Error('Choose how to use this area.');
  requireBeamDrop(f,slab,objects);
  if(f.depth!=null&&!positive(f.depth))throw Error('Enter a positive thickness.');
  if(f.kind==='Beam'&&f.depth!=null&&f.depth>measuredBeamDrop(f,slab,objects)+1e-6)
    throw Error('Beam thickness exceeds the drop. Check both measurements.');
  if(fullHeightKinds.has(f.kind)&&(!positive(f.height)||f.height>(f.localSlab??slab??Infinity)+1e-6))
    throw Error('Enter the height from the floor to the top. Check the room height.');
  if(gapTypes.has(f.kind)&&!(f.kind==='Opening'&&f.openSide)){
    if(!positive(f.height))throw Error('Enter the opening height.');
    if(f.kind==='Window'&&!(Number.isFinite(f.sill)&&f.sill>=0))
      throw Error('Measure from the floor to the bottom of the window.');
    if(f.kind==='WallCutout'&&!(Number.isFinite(f.topDrop)&&f.topDrop>=0))
      throw Error('Enter the distance from the slab to the top of the cutout.');
    const offset=f.kind==='Window'?f.sill:f.kind==='WallCutout'?f.topDrop:0;
    if(Number.isFinite(slab)&&offset+f.height>slab+1e-6)
      throw Error('The opening does not fit. Check its height and the room height.');
  }
  if(!needsBottom(f.kind))return;
  const base=f.localSlab??f.upperLevel??slab,lo=bottomHeight(f,slab,objects);
  const drop=f.heightReading?f.heightReading.from==='slab'?f.heightReading.mm:null:f.drop;
  if(drop!=null&&!positive(drop))throw Error('Enter a positive drop from the slab.');
  if(lo==null&&!positive(drop))throw Error('Enter the height from the floor or the drop from the slab.');
  if(lo!=null&&!positive(lo))throw Error('The bottom must be above the floor. Check the height.');
  const round=pipeKinds.has(f.kind)||f.kind==='Duct'&&f.section==='round';
  const depth=round?serviceDiameter(f):f.kind==='AC'?0:f.depth;
  if(round&&!positive(depth)||roundKinds.has(f.kind)&&!positive(f.width))throw Error('Enter the outside diameter.');
  if(lo!=null&&(Number.isFinite(f.underside)&&Math.abs(f.underside-lo)>.005||
    Number.isFinite(f.drop)&&Number.isFinite(base)&&Math.abs(base-lo-f.drop)>.005))
    throw Error('The floor height and slab drop do not match.');
  if(f.kind==='Duct'&&!positive(depth))throw Error('Enter the duct thickness from top to bottom.');
  const space=Number.isFinite(base)&&lo!=null?base-lo:drop;
  if(space!=null&&space+1e-6<(depth??0))throw Error('The top is above the slab. Check the height and thickness.');
  if(pipeHeightIssue(f,slab,objects)==='invalid')throw Error('Check the pipe height and its reference.');
}

export function windowSill(slab,height,topGap){
  if(!positive(slab)||!positive(height)||!Number.isFinite(topGap)||topGap<0||height+topGap>slab+1e-6)
    throw Error('Check the window height and the gap above it.');
  return Math.max(0,slab-height-topGap);
}

// A full-wall run is calculated. On a taper its square ends must clear both
// corners, even when the centreline has room. Never shorten a taped run.
export function fitBeamToWalls(walls,f){
  if(f.followFaces&&f.fitWall)return fitRunFaces(walls,f);
  const w=walls[f.wall],n=walls.length;
  if(f.kind!=='Beam'||!f.fitWall||!positive(f.width)||!Number.isFinite(f.gap)||f.rotation||f.outline||!w||w.rise||n<3||
    distance(walls[0].start,walls[n-1].end)>1e-6)return f;
  const frame=straightFrame(walls,{...f,run:0,span:w.length});
  if(!frame)return f;
  function intercept(edge){
    if(edge.rise)return null;
    const a=frame.project(edge.start),b=frame.project(edge.end);
    if(Math.abs(a.y-b.y)<1e-7)return null;
    const ts=[0,frame.W].map(y=>(y-a.y)/(b.y-a.y));
    if(ts.some(t=>t < -1e-8||t>1+1e-8))return null;
    return ts.map(t=>a.x+t*(b.x-a.x));
  }
  const start=intercept(walls[(f.wall+n-1)%n]),end=intercept(walls[(f.wall+1)%n]);
  if(!start||!end)return f;
  const run=Math.max(...start),span=Math.min(...end)-run;
  if(!(span>0)||run < -1e-6||run+span>w.length+1e-6)return f;
  if(Math.abs(run-f.run)<1e-7&&Math.abs(span-f.span)<1e-7)return f;
  const next={...f,run:Math.max(0,run),span};
  if(boundaryFit(walls,{points:footprint(w,next)}).outside)return f;
  return next;
}

// The taped length is measured on the centre line. Each end can have its
// own mitre. The offsets are signed displacements at the far long edge.
export function fitRunFaces(walls,f,station=f.run+f.span/2){
  const w=walls[f.wall],eps=1e-6;
  if(!w||w.rise||!f.fitWall||f.rotation||f.outline||!runKinds.has(f.kind)||
     !positive(f.width)||!Number.isFinite(f.gap)||walls.length<3||
     distance(walls[0].start,walls.at(-1).end)>eps)return f;
  const frame=straightFrame(walls,{...f,run:0,span:w.length,mitres:undefined});
  if(!frame)return f;
  const hits=[];
  for(const edge of walls){
    const a=frame.project(edge.start),b=frame.project(edge.end);
    if(edge.rise)continue;
    const dy=b.y-a.y;
    if(Math.abs(dy)<eps||(a.y>f.width/2)===(b.y>f.width/2))continue;
    const slope=(b.x-a.x)/dy,half=slope*f.width/2;
    hits.push({x:a.x+(f.width/2-a.y)*slope,half,
      covers:Math.min(a.y,b.y)<=eps&&Math.max(a.y,b.y)>=f.width-eps});
  }
  hits.sort((a,b)=>a.x-b.x);
  const clean=x=>Math.abs(x)<1e-7?0:x;
  for(let i=0;i+1<hits.length;i++){
    const a=hits[i],b=hits[i+1];
    if(!a.covers||!b.covers||station<a.x-eps||station>b.x+eps)continue;
    const run=clean(a.x),span=clean(b.x)-run;
    if(span<=Math.abs(b.half-a.half)+eps)continue;
    const next={...f,run,span,mitres:[clean(a.half),clean(b.half)]};
    if(!boundaryFit(walls,{points:footprint(w,next)}).outside)return next;
  }
  // Do not keep a previous end profile after the beam crosses a step.
  throw Error('This width crosses a corner or curved face. Move it or choose a fixed length.');
}

// Test the leading corner of the original beam before fitting the ends.
// Otherwise an oblique side wall becomes an end stop and the span collapses.
export function beamDragSnap(walls,f,anchor,tolerance){
  const host=walls[f.wall];
  if(!(tolerance>0)||f.kind!=='Beam'||f.outline||f.rotation||host?.rise||!host||
     f.sprinklers?.length||f.outlets?.length||(!f.fitWall&&f.mitres?.some(Boolean))||
     walls.length<3||distance(walls[0].start,walls.at(-1).end)>1e-6)return null;
  const frame=straightFrame(walls,f);
  if(!frame)return null;
  // Full runs move across the bay, independent of where the user grabbed them.
  const center=f.fitWall?frame.at(frame.L/2,frame.project(anchor).y):anchor;
  const start=frame.at(frame.L/2,frame.W/2);
  const side=walls.reduce((s,w)=>s+w.start.x*w.end.y-w.start.y*w.end.x,0)<0?-1:1;
  let best=null,nearest=Infinity;
  for(const w of walls){
    if(w.rise||w===host)continue;
    const angle=(host.angle-w.angle)*Math.PI/180,sin=Math.abs(Math.sin(angle));
    if(sin<1e-7||sin>0.5+1e-7)continue; // Leave parallel walls and end walls alone.
    const ux=(w.end.x-w.start.x)/w.length,uy=(w.end.y-w.start.y)/w.length;
    const depth=p=>side*((p.y-w.start.y)*ux-(p.x-w.start.x)*uy);
    const d=depth(center),station=(center.x-w.start.x)*ux+(center.y-w.start.y)*uy;
    const reach=(frame.L*sin+frame.W*Math.abs(Math.cos(angle)))/2;
    if(station<0||station>w.length||d>=depth(start)||d>reach+tolerance||
       d < -reach-tolerance||Math.abs(d)>=nearest)continue;
    // A long square-ended beam can fit flush but not at an intermediate
    // offset on the slope. Keep its typed span and seat it directly.
    const gap=!f.fitWall||d<=frame.W/2+tolerance?0:Math.round(d-frame.W/2);
    try{
      const bay=fitRunFaces(walls,{...f,wall:w.index,side,gap,fitWall:true,run:0,span:w.length},station);
      if(!bay.mitres)continue;
      if(f.fitWall){
        // Ignore short returns and recesses which cannot support the original run.
        if(bay.span+1e-6<frame.L*Math.abs(Math.cos(angle)))continue;
        best={wall:w.index,side,station,run:bay.run,gap};
      }else{
        const lo=Math.max(0,bay.run+Math.abs(bay.mitres[0]));
        const hi=Math.min(w.length,bay.run+bay.span-Math.abs(bay.mitres[1]))-frame.L;
        if(hi<lo-1e-6)continue;
        const run=Math.max(lo,Math.min(hi,station-frame.L/2));
        if(boundaryFit(walls,{points:footprint(w,{...f,wall:w.index,run,gap,side})}).outside)continue;
        best={wall:w.index,side,station,run,gap};
      }
      nearest=Math.abs(d);
    }catch{ /* No full-width bay at this corner. Keep the current axis. */ }
  }
  return best;
}

// Re-reference an auto-fit run to a perpendicular wall through the same bay.
// Its width and attached fittings stay measured. Only the span follows the room.
export function fitBeamAxis(walls,f,across=true){
  const host=walls[f.wall],frame=straightFrame(walls,f);
  const center=frame.at(frame.L/2,frame.W/2);
  const axis=host.angle+(across?90:0);
  const refs=walls.filter(w=>!w.rise&&Math.abs(Math.sin((w.angle-axis)*Math.PI/180))<1e-8)
    .map(w=>({w,d:distance(center,closestFacePoint(w,center))})).sort((a,b)=>a.d-b.d);
  let failure;
  for(const {w} of refs){
    const t=w.angle*Math.PI/180,dx=center.x-w.start.x,dy=center.y-w.start.y;
    const station=dx*Math.cos(t)+dy*Math.sin(t),offset=dy*Math.cos(t)-dx*Math.sin(t);
    const next={...f,wall:w.index,side:offset<0?-1:1,gap:Math.max(0,Math.abs(offset)-f.width/2),
      run:0,span:w.length,rotation:0,followFaces:true,fitWall:true,clearanceMeasured:false,positionSource:'wall extent'};
    delete next.mitres;delete next.tapeReading;
    try{
      const fitted=fitRunFaces(walls,next,station);
      return addFeature(walls,[],fitted);
    }catch(err){failure=err;}
  }
  throw failure||Error('No perpendicular wall for Auto-fit here. Select Custom length to turn this beam.');
}

// Rotate about the centre first. At an edge, shift the rectangle just far
// enough to fit. A typed length must never become a shorter auto-fit span.
export function rotatePlacement(walls,f){
  if(f.fitWall)return fitBeamAxis(walls,f);
  const w=walls[f.wall],frame=straightFrame(walls,f);
  const center=frame.at(frame.L/2,frame.W/2);
  const t=w.angle*Math.PI/180,dx=center.x-w.start.x,dy=center.y-w.start.y;
  const x=dx*Math.cos(t)+dy*Math.sin(t),y=(dy*Math.cos(t)-dx*Math.sin(t))*f.side;
  const across=!f.rotation;
  const next={...f,rotation:across?90:0,run:x+(across?f.width:-f.span)/2,
    gap:y-(across?f.span:f.width)/2,positionSource:'placed on plan'};
  delete next.tapeReading;delete next.clearanceMeasured;
  const low=across?f.width:0,high=w.length-(across?0:f.span);
  const closed=walls.length>=3&&distance(walls[0].start,walls.at(-1).end)<1e-6;
  for(let pass=0;pass<12;pass++){
    if(!next.mitres){
      if(high<low-1e-6)break;
      next.run=Math.max(low,Math.min(high,next.run));
    }
    next.gap=Math.max(0,next.gap);
    const points=footprint(w,next);
    if(!closed||!boundaryFit(walls,{points}).outside)return addFeature(walls,[],next);
    // Project the farthest overhanging corner onto its nearest actual face.
    // Recheck the whole footprint, including recesses between corners.
    let shift;
    for(const p of points){
      if(containsPoint(walls,p))continue;
      let nearest;
      for(const edge of walls){
        const q=closestFacePoint(edge,p),d=distance(q,p);
        if(!nearest||d<nearest.d)nearest={d,x:q.x-p.x,y:q.y-p.y};
      }
      if(!shift||nearest.d>shift.d)shift=nearest;
    }
    if(!shift)break;
    next.run+=shift.x*Math.cos(t)+shift.y*Math.sin(t);
    next.gap+=(shift.y*Math.cos(t)-shift.x*Math.sin(t))*f.side;
  }
  throw Error('No room for this length here. Move it or choose Auto-fit.');
}

export function runPiece(walls,f,start,end){
  const frame=straightFrame(walls,f),eps=1e-6;
  if(!frame||!runKinds.has(f.kind)||f.route?.endWidth!=null||!Number.isFinite(start)||!Number.isFinite(end)||
    end-start<=eps)throw Error('Choose a straight section with two distinct ends.');
  const {L,W,at}=frame,w=walls[f.wall];
  const part={...f,span:end-start,fitWall:false,clearanceMeasured:false};
  delete part.uid;delete part.tapeReading;delete part.followFaces;
  if(f.positionSource==='wall extent')part.positionSource=f.clearanceMeasured?'measured offsets':'placed on plan';
  const mitres=[Math.abs(start)<eps?f.mitres?.[0]||0:0,Math.abs(end-L)<eps?f.mitres?.[1]||0:0];
  // A straight cut can still be beyond the projected start of a short
  // reference wall. Keep the room frame even when both new ends are square.
  if(f.mitres)part.mitres=mitres;else delete part.mitres;
  if(f.route){
    const r={...f.route,start:routePoint(f.route,start),length:end-start};
    if(start>eps){delete r.parent;delete r.relativeAngle;delete r.station;}
    if(end<L-eps)delete r.toWall;
    delete r.cornerLength;delete r.edgeSides;
    const outline=routeFootprint(r);
    Object.assign(part,{route:r,outline,...outlineBounds(outline)});
  }else if(f.freeRun){
    const t=w.angle*Math.PI/180;
    const outline=[at(start,0),at(end,0),at(end,W),at(start,W)].map(p=>{
      const x=p.x-w.start.x,y=p.y-w.start.y;
      return {x:x*Math.cos(t)+y*Math.sin(t),y:y*Math.cos(t)-x*Math.sin(t)};
    });
    Object.assign(part,{outline,...outlineBounds(outline)});
  }else{
    const t=(f.rotation||0)*Math.PI/180;
    part.run=f.run+start*Math.cos(t);part.gap=f.gap+start*Math.sin(t);
    if(Math.abs(part.run)<eps)part.run=0;
    if(Math.abs(part.gap)<eps)part.gap=0;
  }
  for(const key of ['outlets','sprinklers']){
    const field=key==='outlets'?'offset':'station',list=[];
    for(const item of f[key]||[]){
      const length=item.length||0,x=item.fromEnd?L-item[field]-length:item[field];
      if(x+length<start-eps||x>end+eps)continue;
      if(x<start-eps||x+length>end+eps||!length&&(Math.abs(x-start)<eps&&start>eps||Math.abs(x-end)<eps&&end<L-eps))
        throw Error('Cut crosses a fitting. Move the outlet or sprinkler first.');
      list.push({...item,[field]:Math.max(0,item.fromEnd?end-x-length:x-start)});
    }
    if(list.length)part[key]=list;else delete part[key];
  }
  return addFeature(walls,[],part);
}

export function splitRun(walls,run,lo,hi=lo){
  const frame=straightFrame(walls,run);
  if(!frame||!(lo>0&&hi>=lo&&hi<frame.L))throw Error('Choose a point between the two ends.');
  const {L,at}=frame,a=at(0,0),b=at(L,0);
  const horizontal=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y);
  const names=horizontal?['left','right']:['top','bottom'];
  if(horizontal?b.x<a.x:b.y<a.y)names.reverse();
  const pieces=[runPiece(walls,run,0,lo),runPiece(walls,run,hi,L)];
  for(const key of ['outlets','sprinklers']){
    if(pieces.reduce((n,p)=>n+(p[key]?.length||0),0)!==(run[key]?.length||0))
      throw Error('This cut would remove a fitting. Move it first.');
  }
  return {run,names,lengths:[lo,L-hi],pieces,lo,hi};
}

// A cut is a change to the straight section only. Keep the parent bend on
// the first piece and the downstream fittings, branches and bend on the last.
export function reconnectCut(walls,objects,cut,kept,which){
  const {run,lo,hi}=cut;
  const first=which===1?null:kept[0],last=which===0?null:kept.at(-1);
  const parent=objects.find(o=>o.uid===run.route.parent);
  if(!first&&parent)throw Error('This end is connected. Keep both pieces or detach the previous section first.');
  const blocked='This cut would detach a branch or bend. Keep both pieces or move the cut.';
  if(parent?.route?.cornerBend&&run.route.station==null)
    first.route.cornerLength=first.route.length+parent.route.radius+parent.route.width/2;
  const next=objects.flatMap(f=>{
    if(f===run)return kept;
    if(f.route?.parent!==run.uid)return [f];
    const r={...f.route};
    if(first&&r.station!=null&&r.station<=lo)return [f];
    if(!last||(r.station!=null&&r.station<hi))throw Error(blocked);
    r.parent=last.uid;
    if(r.station!=null)r.station-=hi;
    else if(r.cornerBend)last.route.cornerLength=last.route.length+r.radius+r.width/2;
    return [{...f,route:r}];
  });
  const rebuilt=rebuildRoutes(next,walls);
  for(const [i,f] of rebuilt.entries()){
    if(f.route&&f.outline.some((p,j)=>distance(p,next[i].outline[j])>1e-5))
      throw Error('That cut changes a connected bend. Cut farther from the bend.');
  }
  return rebuilt;
}

// A tapered room can be wider than the wall used as its reference.
// Place a measured straight length in that bay without changing its size.
export function placeFixedRun(walls,f,station){
  const w=walls[f.wall];
  if(!w||f.rotation||f.fitWall||!runKinds.has(f.kind)||f.outline||!positive(f.span)||f.span<=w.length)return f;
  const bay=fitRunFaces(walls,{...f,fitWall:true},station);
  if(!bay.mitres)throw Error('Choose two measured ends for this length.');
  const [a,b]=bay.mitres;
  const from=bay.run+Math.abs(a),to=bay.run+bay.span-Math.abs(b);
  if(f.span>to-from+1e-6){
    if(Math.abs(f.span-bay.span)<1e-6)return {...f,run:bay.run,mitres:[a,b]};
    throw Error('This length cannot fit with square ends here. Move it or choose Auto-fit.');
  }
  return {...f,run:Math.max(from,Math.min(station-f.span/2,to-f.span)),mitres:[0,0]};
}
