import {wallWinding,withSymbols,doorStyles,openingKinds} from './openings.js';
import {DXF_TEMPLATE,MODEL_OWNER} from './dxf-template.js';
import {arcExtrema,arcFrame,curvedIntersections,radiusFromRise} from './curves.js';

// The drawing stays in measured model space. Only text and symbols scale with
// the sheet. Use the same single Y-axis conversion for entities and dimensions.
const pt=(x,y)=>({x,y});
const offset=(p,v,t)=>pt(p.x+t*v.x,p.y+t*v.y);
const mm=n=>Number(n.toFixed(3)).toString();
const clean=s=>String(s).replace(/[\x00-\x1f\x7f]/g,' ').replace(/×/g,'x').replace(/·/g,'-').replace(/≈/g,'~');
const tag=(k,v)=>{
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Invalid CAD coordinate. Check the room measurements.');
  return k+'\n'+v+'\n';
};
const xyz=(p,k=10)=>tag(k,p.x)+tag(k+10,-p.y)+tag(k+20,0);
// Preserve legacy scene keys internally while publishing neutral layer names.
const layerName=name=>'Field_'+(name==='Sunrooof'?'CeilingPanel':name);
const palette={
  EPT_Floor:[5,30,0x10628c],EPT_Ceiling:[30,30,0x92520a],
  WallCutout:[5,20,0x334865],Door:[3,20,0x35685b],Window:[4,20,0x176c80],Wall:[7,50],WallGraphic:[7,30,0x495453],WallFace:[7,35],SunkenSlab:[191,30,0x7953a2],Beam:[94,30,0x217549],Column:[7,40],
  FirePipe:[1,30,0xc22c38],Sprinkler:[1,30,0xc22c38],Duct:[144,30,0x147590],
  Grille:[144,25,0x11677a],ACPipe:[144,25,0x167e94],Sunrooof:[32,35,0xb37c22],
  Dimensions:[5,15,0x315baf],Keys:[6,20,0xae286f],Leaders:[8,13,0x89979b],
  Ruling:[9,13,0xb0bdbd],Headings:[96,25,0x117063],FieldNotes:[7,18],
  Symbols:[1,25,0xc22c38],Review:[34,18,0xb25924],Shading:[7,0]
};
const codes={SunkenSlab:'SS',Beam:'B',Column:'C',FirePipe:'FP',ACPipe:'AP',Duct:'D',Grille:'G',WallCutout:'WC',Door:'DR',Window:'WN',Opening:'OP',Sprinkler:'S',Pipe:'P',PlumbingPipe:'PL',AC:'AC',WallFace:'F',Stair:'ST',Partition:'PT'};
const fill={SunkenSlab:0xede5fc,Beam:0xd2ecd9,Column:0x303a3b,FirePipe:0xf9cdca,Duct:0xd9eef1,Grille:0xaddbdf};
function span(points){
  const limits={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
  for(const {x,y} of points){
    limits.left=Math.min(x,limits.left);limits.right=Math.max(x,limits.right);
    limits.top=Math.min(y,limits.top);limits.bottom=Math.max(y,limits.bottom);
  }
  return limits;
}
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// Test the actual line, so a slanted edge or leader does not reserve its
// entire bounding rectangle when choosing a spot for the next label.
function crosses(a,b,box){
  if(Math.max(a.x,b.x)<box.left||Math.min(a.x,b.x)>box.right||
     Math.max(a.y,b.y)<box.top||Math.min(a.y,b.y)>box.bottom)return false;
  const x=b.y-a.y,y=a.x-b.x;
  const d=x*(box.left+box.right-2*a.x)+y*(box.top+box.bottom-2*a.y);
  return Math.abs(d)<=Math.abs(x)*(box.right-box.left)+Math.abs(y)*(box.bottom-box.top);
}
const width=s=>[...s].reduce((n,c)=>n+(/[ ilI.,|:]/.test(c)?.54:/[WM@]|[^\x00-\xff]/.test(c)?1.55:1.02),0);
function wrap(value,limit){
  const lines=[];
  let current='';
  for(const word of clean(value).trim().split(/\s+/)){
    if(current&&width(current+' '+word)>limit){lines.push(current);current='';}
    if(width(word)>limit){
      for(const c of word){
        if(width(current+c)>limit){lines.push(current);current='';}
        current+=c;
      }
    }else current+=(current?' ':'')+word;
  }
  if(current)lines.push(current);
  return lines;
}
// Compact plan labels use measured fields, never values parsed out of the register.
function planLabel(n,id,info){
  const f=n.feature,r=f.route,head=f.sprinklers?.[n.headIndex],outlet=f.outlets?.[n.outletIndex];
  const size=(a,b)=>mm(a)+' x '+mm(b);
  const key=(f.approximate?'~ ':'')+id;
  const name=info.label?.toUpperCase();
  const rows=[];
  if(head){
    rows.push(key+'  '+head.type.toUpperCase()+' SPRINKLER');
    const part=head.type==='upright'?'TOP':head.type==='concealed'?'PLATE':'BOTTOM';
    rows.push(head.level==null?'CHECK HEIGHT':part+' '+mm(head.level)+' ABOVE FLOOR');
    if(!head.checked)rows.push('CHECK POSITION');
  }else if(outlet){
    const under=outlet.face==='bottom';
    rows.push(key+(under?'  UNDER DUCT':'  SIDE OUTLET'),size(outlet.length,outlet.depth)+
      (under&&outlet.drop!=null?'   DROP '+mm(outlet.drop)+' FROM DUCT':''));
    if(!outlet.checked)rows.push('CHECK POSITION');
  }else if(info.opening){
    rows.push(key+'  '+name+'  '+mm(f.span)+(f.height!=null?' x '+mm(f.height):''));
    if(f.kind==='WallCutout'){
      rows.push(f.topDrop==null?'TOP DROP PENDING':'SLAB TO TOP '+mm(f.topDrop));
      if(f.height==null)rows.push('HEIGHT PENDING');
    }
    if(f.kind==='Door'&&f.destination)rows.push(...wrap('TO '+f.destination,24));
    if(f.kind==='Door'&&f.swing!=='plain')rows.push(Object.hasOwn(doorStyles,f.swing)&&f.swing!=='auto'?doorStyles[f.swing].toUpperCase():'SWING SCHEMATIC');
    if(f.sill!=null)rows.push('SILL '+mm(f.sill)+' ABOVE FLOOR');
  }else if(f.kind==='WallFace'){
    rows.push(key+'  WALL FACE  '+mm(f.span));
  }else{
    const beam=f.kind==='Beam';
    const level=info.heightConflict?'CHECK HEIGHT':f.heightReading?.from==='sunken'?
      'DROP '+mm(f.heightReading.mm)+' FROM SUNKEN SLAB':info.drop>=0&&Number.isFinite(info.drop)?'DROP '+mm(info.drop):
      beam?'CHECK DROP':f.heightReading?.from==='floor'?'BOTTOM '+mm(f.heightReading.mm)+' ABOVE FLOOR':
      f.underside!=null?'BOTTOM '+mm(f.underside)+' ABOVE FLOOR':'';
    rows.push((beam?'BEAM '+key:key+'  '+name)+(level?'  '+level:''));
    if(f.pointOnly)rows.push('CENTRE ONLY');
    else if(r){
      const section=(info.pipe?'DIA ':'W ')+mm(r.width)+(r.endWidth?' TO '+mm(r.endWidth):'');
      rows.push(section+'  '+(r.turn?(r.autoBend||r.unknownBend?'~ BEND':'INSIDE R '+mm(r.radius)):
        (r.edgeSides?'EDGE ':r.cornerLength!=null?'TO CORNER / END ':'RUN ')+mm(info.tape)));
    }else if(f.outline){
      if(info.edgePipe)rows.push('DIA '+mm(info.edgePipe.diameter)+'  CL '+mm(info.edgePipe.length));
      else if(f.freeRun)rows.push(size(...[1,3].map(i=>Math.hypot(f.outline[i].x-f.outline[0].x,f.outline[i].y-f.outline[0].y))));
      else {
        if(f.outline.some(p=>p.rise))rows.push('CURVED OUTLINE');
        else {
          const box=span(f.outline);
          rows.push('EXTENTS '+size(box.right-box.left,box.bottom-box.top));
        }
      }
    }else if(info.round||f.shape==='round')rows.push('DIA '+mm(f.width));
    else if(info.pipe||f.section==='round'){
      rows.push(f.approximate&&f.width>f.span?size(f.span,f.width)+'  CHECK DIA':'DIA '+mm(f.width)+'  RUN '+mm(f.span));
    }else if(f.mitres?.some(Boolean))rows.push('CL '+mm(f.span)+' x '+mm(f.width));
    else rows.push(size(f.span,f.width));
    if(f.stairs)rows.push(f.stairs.count+' TREADS');
    if(f.height!=null)rows.push('HT '+mm(f.height));
    if(f.localSlab!=null&&f.localSlab!==info.slab)rows.push('LOCAL SLAB '+mm(f.localSlab));
  }
  if(!head&&!outlet&&f.name&&f.name.toUpperCase()!==name)rows.push(...wrap(f.name,24));
  return rows;
}

// A separate graphic outside the measured face. Start with the already
// split wall paths so no wall line can run across an opening.
export function wallGraphic(paths,walls,winding,spacing){
  const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const same=(a,b)=>length(a,b)<1e-6;
  const parts=paths.filter(p=>p.layer==='Wall'&&p.wallIndex!=null&&!same(...p.points)).map(path=>{
    const [a,b]=path.points,w=walls[path.wallIndex];
    if(!path.bulge){
      const unit=winding/length(a,b);
      const normal=pt((b.y-a.y)*unit,(a.x-b.x)*unit);
      return {a,b,n1:normal,n2:normal};
    }
    const c=arcFrame(w),sign=-winding*Math.sign(w.rise);
    const radial=q=>pt(sign*(q.x-c.x)/c.radius,sign*(q.y-c.y)/c.radius);
    if(sign<0)spacing=Math.min(spacing,.45*c.radius);
    return {a,b,n1:radial(a),n2:radial(b),c,sign,rise:w.rise};
  });
  // Keep a short return in a recessed corner from reversing direction.
  const joins=[];
  for(const [i,p] of parts.entries()){
    const next=parts[(i+1)%parts.length];
    if(!same(p.b,next.a))continue;
    const u=p.n2,v=next.n1,d=1+u.x*v.x+u.y*v.y;
    const join=d>.5?pt((u.x+v.x)/d,(u.y+v.y)/d):null;
    if(join&&winding*(u.x*v.y-u.y*v.x)<-1e-8){
      const trim=Math.hypot(join.x-u.x,join.y-u.y);
      spacing=Math.min(spacing,.45*Math.min(length(p.a,p.b),length(next.a,next.b))/trim);
    }
    joins.push({p,next,join});
    p.endJoined=next.startJoined=true;
  }
  const lines=[];
  const connect=(a,b)=>{if(!same(a,b))lines.push([a,b]);};
  for(const p of parts){
    p.start=offset(p.a,p.n1,spacing);
    p.end=offset(p.b,p.n2,spacing);
    if(p.c){
      p.radius=p.c.radius+p.sign*spacing;
      p.rise*=p.radius/p.c.radius;
    }
    p.length=length(p.start,p.end);
    if(!p.startJoined)connect(p.a,p.start);
    if(!p.endJoined)connect(p.b,p.end);
  }
  // Intersect adjacent offsets using their untrimmed frames. Editing an
  // endpoint first would change the radius used to join the opposite end.
  for(const {p,next,join} of joins){
    if(same(p.end,next.start))continue;
    if(p.c||next.c){
      const hits=curvedIntersections(p,next).sort((a,b)=>length(p.b,a)-length(p.b,b));
      if(hits.length&&length(p.b,hits[0])<2*spacing){
        p.trimEnd=next.trimStart=hits[0];
        continue;
      }
    }
    if(!join){connect(p.end,next.start);continue;}
    const corner=offset(p.b,join,spacing);
    if(p.c)connect(p.end,corner);else p.trimEnd=corner;
    if(next.c)connect(corner,next.start);else next.trimStart=corner;
  }
  for(const p of parts){
    p.start=p.trimStart??p.start;
    p.end=p.trimEnd??p.end;
    if(!p.c)connect(p.start,p.end);
  }
  return {lines,arcs:parts.filter(p=>p.c),spacing};
}

// The PDF uses the same dimension positions and collision-free labels as
// the DXF, before the model-space title, register and review notes are added.
export function writeCad(scene,details,plot){
  scene=withSymbols(scene);
  let handle=0x3000;
  const id=()=>(handle++).toString(16).toUpperCase();
  const layers=new Set(),model=[],blocks=[],records=[],occupied=[],bounds=[];
  const entity=(type,name,owner=MODEL_OWNER,rgb=null)=>{
    if(name)layers.add(name);
    return tag(0,type)+tag(5,id())+tag(330,owner)+tag(100,'AcDbEntity')+tag(8,name?layerName(name):'0')+(rgb!=null?tag(420,rgb):'');
  };
  const line=(a,b,layer,owner)=>{
    plot?.lines.push({a,b,layer:layer||'Dimensions'});
    return entity('LINE',layer,owner)+tag(100,'AcDbLine')+xyz(a)+xyz(b,11);
  };
  const rule=(a,b,layer='Ruling')=>{bounds.push(a,b);model.push(line(a,b,layer));};
  const circle=(p,r,layer)=>entity('CIRCLE',layer)+tag(100,'AcDbCircle')+xyz(p)+tag(40,r);
  function text(p,value,height,layer,center=false,angle=0,owner){
    plot?.labels.push({p,value,height,layer:layer||'Dimensions',center,angle});
    const s=clean(value),w=width(s)*height;
    const dx=Math.abs(w*Math.cos(angle))+Math.abs(1.5*height*Math.sin(angle));
    const dy=Math.abs(w*Math.sin(angle))+Math.abs(1.5*height*Math.cos(angle));
    if(!owner||owner!==registerOwner)bounds.push(pt(p.x-(center?dx/2:0),p.y-dy),pt(p.x+(center?dx/2:dx),p.y+dy));
    return entity('TEXT',layer,owner)+tag(100,'AcDbText')+xyz(p)+tag(40,height)+tag(1,s)+tag(50,-angle*180/Math.PI)+
      tag(7,'Standard')+(center?tag(72,1)+xyz(p,11):'')+tag(100,'AcDbText')+(center?tag(73,2):'');
  }
  let registerOwner;
  const walls=scene.walls||[];
  const measured=[];
  for(const path of scene.paths){
    const {points,center,radius,layer}=path;
    bounds.push(...points,...(path.extrema||[]));
    if(center)bounds.push(pt(center.x-radius,center.y-radius),pt(center.x+radius,center.y+radius));
    if(path.headPoint||path.feature?.pointOnly)
      measured.push(entity('POINT',layer)+tag(100,'AcDbPoint')+xyz(center));
    else if(center)measured.push(circle(center,radius,layer));
    else measured.push(entity('LWPOLYLINE',layer)+tag(100,'AcDbPolyline')+tag(90,points.length)+tag(70,path.closed?1:0)+
      points.map((q,i)=>{
        const bulge=path.bulges?.[i]??(i===0?path.bulge:0);
        return tag(10,q.x)+tag(20,-q.y)+(bulge?tag(42,bulge):'');
      }).join(''));
    // The fills are optional display layers. No wall thickness is inferred.
    if(layer==='Column'){
      occupied.push(span(points));
      if(center&&radius>0){
        model.push(entity('HATCH','Shading',MODEL_OWNER,fill.Column)+tag(100,'AcDbHatch')+xyz(pt(0,0))+
          tag(210,0)+tag(220,0)+tag(230,1)+tag(2,'SOLID')+tag(70,1)+tag(71,0)+tag(91,1)+
          tag(92,3)+tag(72,1)+tag(73,1)+tag(93,2)+[1,-1].map(sign=>tag(10,center.x+sign*radius)+tag(20,-center.y)+tag(42,1)).join('')+
          tag(97,0)+tag(75,0)+tag(76,1)+tag(98,0));
      }
    }
    if(path.closed&&fill[layer]&&!center&&points.length>=3){
      model.push(entity('HATCH','Shading',MODEL_OWNER,fill[layer])+tag(100,'AcDbHatch')+xyz(pt(0,0))+
        tag(210,0)+tag(220,0)+tag(230,1)+tag(2,'SOLID')+tag(70,1)+tag(71,0)+tag(91,1)+
        tag(92,3)+tag(72,path.bulges?1:0)+tag(73,1)+tag(93,points.length)+
        points.map((q,i)=>tag(10,q.x)+tag(20,-q.y)+(path.bulges?tag(42,path.bulges[i]||0):'')).join('')+
        tag(97,0)+tag(75,0)+tag(76,1)+tag(98,0));
    }
  }
  const planPoints=walls.flatMap(w=>[w.start,w.end,...arcExtrema(w)]);
  bounds.push(...planPoints);
  if(!bounds.length)throw Error('Draw a wall or site object before exporting.');
  model.push(...measured);
  const plan=span(planPoints.length?planPoints:bounds);
  const size=Math.max(plan.right-plan.left,plan.bottom-plan.top,1);
  const count=scene.notes.filter(n=>n.feature).length;
  const h=size/(count>22?138:count>10?112:88);
  const winding=wallWinding(walls,scene.notes);
  const schedule=[],serial={},labels=[],eptTags=[];

  const edges=[],solids=[],leaders=[];
  for(const path of scene.paths){
    if(path.layer==='Elevation'||path.center)continue;
    if(path.closed&&fill[path.layer])solids.push(span(path.points));
    path.points.forEach((p,i)=>{
      if(i||path.closed)edges.push([p,path.points.at(i-1),path]);
    });
  }
  const graphic=wallGraphic(scene.paths,walls,winding,Math.min(size/90,1.35*h));
  for(const [a,b] of graphic.lines){
    rule(a,b,'WallGraphic');
    edges.push([a,b]);
  }
  for(const {c,start,end,radius,rise} of graphic.arcs){
    // DXF arcs travel counterclockwise in the upward-positive CAD frame.
    plot?.arcs.push({start,end,radius,rise});
    const degrees=p=>(Math.atan2(c.y-p.y,p.x-c.x)*180/Math.PI+360)%360;
    const [a,b]=rise>0?[start,end]:[end,start];
    model.push(entity('ARC','WallGraphic')+tag(100,'AcDbCircle')+xyz(c)+tag(40,radius)+
      tag(100,'AcDbArc')+tag(50,degrees(a))+tag(51,degrees(b)));
    bounds.push(start,end);
    for(const angle of [0,90,180,270]){
      if((angle-degrees(a)+360)%360<=(degrees(b)-degrees(a)+360)%360)
        bounds.push(pt(c.x+radius*Math.cos(angle*Math.PI/180),c.y-radius*Math.sin(angle*Math.PI/180)));
    }
  }
  // Native linear dimensions aligned with the wall with anonymous picture blocks for readers
  // which display the stored graphics instead of regenerating dimensions.
  function dimension(a,b,normal,gap,prefix,scale=1,fallback=false,elevation=false){
    const len=Math.hypot(b.x-a.x,b.y-a.y),u=pt((b.x-a.x)/len,(b.y-a.y)/len);
    const label=prefix+mm(len),font=h*scale;
    let angle=Math.atan2(u.y,u.x);
    if(angle>Math.PI/2+.00001)angle-=Math.PI;
    if(angle<=-Math.PI/2+.00001)angle+=Math.PI;
    const A=offset(a,normal,gap),B=offset(b,normal,gap);
    const mid=offset(A,u,len/2);
    const gapText=(width(label)/2+.65)*font;
    const short=gapText*2>len;
    const labelAt=short?offset(mid,normal,1.45*font):mid;
    const dx=Math.abs(u.x)*gapText+Math.abs(u.y)*font,dy=Math.abs(u.y)*gapText+Math.abs(u.x)*font;
    const box={left:labelAt.x-dx,top:labelAt.y-dy,right:labelAt.x+dx,bottom:labelAt.y+dy};
    if(fallback!==true&&occupied.some(o=>intersects(o,box)))return false;
    if(!fallback&&edges.some(([a,b])=>crosses(a,b,box)))return false;
    occupied.push(box);
    const name='*D'+(records.length+1),owner=id();
    records.push(tag(0,'BLOCK_RECORD')+tag(5,owner)+tag(330,'9')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbBlockTableRecord')+
      tag(2,name)+tag(340,0)+tag(70,0)+tag(280,1)+tag(281,0));
    const body=[entity('BLOCK',null,owner)+tag(100,'AcDbBlockBegin')+tag(2,name)+tag(70,1)+xyz(pt(0,0))+tag(3,name)+tag(1,'')];
    const stroke=(p,q)=>{bounds.push(p,q);body.push(line(p,q,null,owner));};
    for(const [p,q] of [[a,A],[b,B]]){
      if(gap)stroke(offset(p,normal,(elevation?0:graphic.spacing)+.28*font),offset(q,normal,.65*font));
      const d=pt(u.x+normal.x,u.y+normal.y);
      stroke(offset(q,d,-.43*font),offset(q,d,.43*font));
    }
    edges.push([A,B],[a,A],[b,B]);
    if(short)stroke(A,B);
    else{stroke(A,offset(mid,u,-gapText));stroke(offset(mid,u,gapText),B);}
    body.push(text(labelAt,label,font,null,true,angle,owner),entity('ENDBLK',null,owner)+tag(100,'AcDbBlockEnd'));
    blocks.push(body.join(''));
    model.push(entity('DIMENSION','Dimensions')+tag(100,'AcDbDimension')+tag(280,0)+tag(2,name)+tag(3,'Standard')+
      xyz(B)+xyz(labelAt,11)+tag(70,32)+tag(71,5)+tag(1,prefix+'<>')+tag(100,'AcDbAlignedDimension')+xyz(a,13)+xyz(b,14)+tag(50,-angle*180/Math.PI)+tag(100,'AcDbRotatedDimension'));
    return true;
  }
  for(const w of walls){
    const normal=pt(winding*(w.end.y-w.start.y)/w.length,-winding*(w.end.x-w.start.x)/w.length);
    const id='W'+(w.index+1),prefix=id+'  '+(w.approximate?'~ ':'')+(w.rise?'CH ':'');
    const opening=scene.notes.some(n=>n.feature?.wall===w.index&&openingKinds.has(n.feature.kind));
    const gap=(opening?7:4)*h+Math.max(0,-w.rise*winding);
    let placed=false;
    for(let k=0;k<5&&!placed;k++)placed=dimension(w.start,w.end,normal,gap+k*h*3,prefix);
    if(!placed)placed=dimension(w.start,w.end,normal,gap+15*h,prefix,.75,true);
    if(w.rise||w.derived||w.alignFirst||w.approximate||!placed){
      const lines=[(w.approximate?'Approx. ':'')+mm(w.length)+(w.rise?' mm chord':' mm')+(w.derived||w.alignFirst?' calculated':'')];
      if(w.rise)lines.push('Rise '+mm(w.rise)+' mm','R '+mm(radiusFromRise(w.length,w.rise))+(w.curveMethod==='radius'?' measured':' calculated')+' mm');
      schedule.push({id,lines});
    }
  }
  const features=scene.notes.filter(n=>n.feature);
  // Fit text along the object's long axis first. A small or crowded symbol
  // gets a short leader to the nearest free text box, never an ID on its own.
  function marker({n,rows,opening}){
    const f=n.feature;
    const shape=f&&scene.paths.find(a=>a.feature===f&&a.outletIndex===n.outletIndex&&a.headIndex===n.headIndex&&!a.branch);
    const points=shape?.points||[];
    const p=n.outletIndex!=null&&points.length===4?
      pt((points[0].x+points[2].x)/2,(points[0].y+points[2].y)/2):n.p;
    let angle=0;
    if(points.length===4&&!shape.center&&!shape.bulges){
      const [a,b,,d]=points;
      const end=Math.hypot(b.x-a.x,b.y-a.y)>=Math.hypot(d.x-a.x,d.y-a.y)?b:d;
      angle=Math.atan2(end.y-a.y,end.x-a.x);
      if(angle>Math.PI/2)angle-=Math.PI;
      if(angle<=-Math.PI/2)angle+=Math.PI;
    }
    const maxWidth=Math.max(...rows.map(width))+.9;
    const across=rows.length*1.65+.35;
    const base=n.eptTag?Math.min(38,h*.85):h*(count>28?.78:.98);
    let best,score=Infinity;
    const consider=(q,font,rotation,inside)=>{
      const ux=Math.abs(Math.cos(rotation)),uy=Math.abs(Math.sin(rotation));
      const rx=(ux*maxWidth+uy*across)*font/2,ry=(uy*maxWidth+ux*across)*font/2;
      const box={left:q.x-rx,right:q.x+rx,top:q.y-ry,bottom:q.y+ry};
      if(occupied.some(o=>intersects(box,o)))return;
      const dx=p.x-q.x,dy=p.y-q.y;
      const m=Math.min(rx/Math.abs(dx),ry/Math.abs(dy),1);
      const tip=pt(q.x+dx*m,q.y+dy*m);
      const crossed=edges.some(([a,b,path])=>!(inside&&shape===path)&&crosses(a,b,box));
      if(crossed)return;
      const cost=Math.hypot(p.x-tip.x,p.y-tip.y)/h+
        (leaders.some(([a,b])=>crosses(a,b,box))?24:0)+
        (!inside&&solids.some(o=>intersects(o,box))?8:0)+
        (!inside&&occupied.some(o=>crosses(p,tip,o)&&!(o.left<=p.x&&o.right>=p.x&&o.top<=p.y&&o.bottom>=p.y))?18:0);
      if(cost<score){best={box,q,font,rotation,tip,inside};score=cost;}
    };
    if(!opening&&points.length===4&&!shape.center&&!shape.bulges&&!f.outline&&f.kind!=='Column'&&n.outletIndex==null){
      const [a,b,c,d]=points;
      const length=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y);
      const sizes=[Math.min(length(a,b),length(d,c)),Math.min(length(a,d),length(b,c))].sort((a,b)=>b-a);
      const font=Math.min(base,sizes[0]/maxWidth,sizes[1]/across);
      if(font>=base*.76)consider(p,font,angle,true);
    }
    if(!best){
      const font=base*.93;
      const dirs=[[0,-1],[0,1],[1,0],[-1,0]];
      for(let k=0;k<18&&k+.8<score;k++){
        for(const [x,y] of dirs){
          const delta=(k+.8)*h;
          const position=pt(p.x+x*(maxWidth*font/2+delta),p.y+y*(across*font/2+delta));
          consider(position,font,0,false);
          for(const shift of [-1,1,-2,2]){
            const sideways=shift*(k+1)*h;
            consider(pt(position.x+y*sideways,position.y+x*sideways),font,0,false);
          }
        }
      }
      // Even in a dense plan never cover another label.
      for(let k=18;!best;k+=2)consider(pt(p.x,p.y+k*h),font,0,false);
    }
    const {q,box,font,rotation,tip,inside}=best;
    occupied.push(box);
    if(!inside){
      rule(p,tip,'Leaders');
      leaders.push([p,tip]);
    }
    const normal=pt(-Math.sin(rotation),Math.cos(rotation));
    rows.forEach((s,i)=>model.push(text(offset(q,normal,(i-(rows.length-1)/2)*font*1.65),s,font,'Keys',true,rotation)));
  }
  // Dimensions for openings reference the actual jambs on the measured face.
  for(const n of features){
    const f=n.feature;
    if(!openingKinds.has(f.kind))continue;
    const w=walls[f.wall],u=pt((w.end.x-w.start.x)/w.length,(w.end.y-w.start.y)/w.length);
    const a=offset(w.start,u,f.run),b=offset(w.start,u,f.run+f.span),normal=pt(winding*u.y,-winding*u.x);
    if(!dimension(a,b,normal,3*h,'',.85)&&!dimension(a,b,normal,10*h,'',.85))
      dimension(a,b,normal,13*h,'',.75,true);
  }
  for(const p of scene.paths.filter(p=>p.headPoint||p.feature?.pointOnly)){
    const c=p.center,r=.75*h;
    occupied.push(span([pt(c.x-r,c.y-r),pt(c.x+r,c.y+r)]));
    plot?.symbols.push({c,r});
    model.push(circle(c,r,'Symbols'));
    rule(pt(c.x-r,c.y),pt(c.x+r,c.y),'Symbols');
    rule(pt(c.x,c.y-r),pt(c.x,c.y+r),'Symbols');
  }
  for(const n of scene.notes){
    if(n.wallIndex!=null)continue;
    if(n.eptTag){
      eptTags.push({n,rows:[n.text],opening:true});
      continue;
    }
    if(!n.feature){
      if(n.panel){
        const id='SR'+(serial.SR=(serial.SR||0)+1);
        labels.push({n,rows:[id,...wrap(n.text,24)]});schedule.push({id,lines:[n.text,...(n.gapNotes||[])]});
      }else{
        const font=Math.min(h,45);
        model.push(text(n.p,n.text,font,'FieldNotes'));
        if(scene.eptDimensions?.length)occupied.push({left:n.p.x,top:n.p.y-1.4*font,
          right:n.p.x+width(clean(n.text))*font,bottom:n.p.y+.3*font});
      }
      continue;
    }
    const f=n.feature,info=details(n),{gaps,drop,opening}=info;
    const prefix=n.headIndex!=null?'S':n.outletIndex!=null?'G':codes[f.kind]||'X';
    const id=prefix+(serial[prefix]=(serial[prefix]||0)+1);
    const beam=drop!=null&&f.kind==='Beam';
    labels.push({n,rows:planLabel(n,id,info),opening});
    const note=n.text.replace(/ · start -(\d+(?:\.\d+)?) mm · /,' · $1 mm before wall start · ');
    const lines=note.split(' · ').map(s=>s.replace(/(-?\d+\.\d{5,})(?= mm| ×|$)/g,v=>mm(+v))).filter(Boolean);
    if(f.approximate&&f.width>f.span&&!f.route&&!f.outline&&prefix!=='S'&&prefix!=='G'){
      const run=lines.findIndex(s=>s.endsWith(' mm run'));
      if(run>=0&&lines[run+1]?.startsWith('Ø'))lines.splice(run,2,mm(f.span)+' x '+mm(f.width)+' mm footprint','Check diameter');
    }
    if(beam&&!lines.some(l=>l.includes('Beam drop')))lines.push('Beam drop '+mm(drop)+' mm');
    if(gaps?.length&&!opening){
      const gap=g=>g.end&&Number.isFinite(g.mm)?(g.mm<0?'OUT '+mm(-g.mm):mm(g.mm)):'-';
      lines.push('Gaps   '+gaps.map(g=>g.side[0]+' '+gap(g)).join('    '));
    }
    schedule.push({id,lines});
  }

  // Explicit plan dimensions take priority over automatic panel gaps.
  // Try both sides first, then allow explicit dimensions over dense panel linework.
  for(const {a,b,id} of scene.measurements||[]){
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    if(!Number.isFinite(len)||len<1e-6)continue;
    const normal=pt((a.y-b.y)/len,(b.x-a.x)/len);
    const reverse=pt(-normal.x,-normal.y);
    const place=fallback=>[0,4,-4,9,-9].some(step=>
      dimension(a,b,step<0?reverse:normal,Math.abs(step)*h,id+'  ',.88,fallback));
    if(!place(false)&&!place('overLinework'))dimension(a,b,normal,0,id+'  ',.88,true);
  }

  // Only draw readable, non-overlapping frame clearances. All four
  // directional values remain available in the register and PDF.
  for(const {a,b} of scene.panelGaps||[]){
    const len=Math.hypot(a.x-b.x,a.y-b.y);
    if(len>h*8)dimension(a,b,pt((a.y-b.y)/len,(b.x-a.x)/len),0,'',.86);
  }

  // Reserve beam and duct interiors before placing nearby callouts.
  const priority=({n})=>n.outletIndex!=null||n.headIndex!=null?2:['Beam','Duct'].includes(n.feature?.kind)?0:1;
  labels.sort((a,b)=>priority(a)-priority(b)).forEach(marker);

  // Keep plan labels clear of wall strokes. When two points are vertically
  // aligned they share an anchor on the plan, but each has its own leader.
  if(scene.eptDimensions?.length){
    for(const path of scene.paths){
      if(path.layer!=='Elevation'&&!(path.center&&path.layer?.startsWith('EPT_')))continue;
      if(path.center){
        const {x,y}=path.center,r=path.radius;
        occupied.push({left:x-r,right:x+r,top:y-r,bottom:y+r});
      }else path.points.forEach((p,i)=>{if(i||path.closed)edges.push([path.points.at(i-1),p]);});
    }
    for(const {a,b,normal,gap,prefix} of scene.eptDimensions){
      // On a crowded face try a parallel lane. Never change the measured
      // endpoints, and keep every reading in the adjacent point register.
      const scale=Math.min(.78,34/h);
      const reverse=pt(-normal.x,-normal.y);
      const lane=(side,step,factor=1)=>dimension(a,b,side,gap+step,prefix,scale*factor,false,true);
      if([0,85,170,255].some(step=>lane(normal,step)))continue;
      // Adjacent outlets often share a level. Use the other side of the
      // measurement line and a smaller type size before falling back to the list.
      if([85,170,255].some(step=>lane(reverse,step)))continue;
      for(let i=0;i<=16;i++){
        if(lane(normal,i*60,.72)||(i&&lane(reverse,i*60,.72)))break;
      }
    }
  }
  for(const tag of eptTags)marker(tag);

  if(plot){
    plot.bounds=span(bounds);
    return plot;
  }

  // Retain the complete register as an insertable block. Its contents do not
  // extend model-space limits or compete with the survey at Zoom Extents.
  const reviews=scene.review||[];
  const draft=reviews.some(v=>/^DRAFT\b/.test(v))||scene.notes.some(n=>n.panel);
  const register='FIELD_MEASUREMENTS';
  if(schedule.length||reviews.length){
    const owner=id();
    registerOwner=owner;
    records.push(tag(0,'BLOCK_RECORD')+tag(5,owner)+tag(330,'9')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbBlockTableRecord')+
      tag(2,register)+tag(340,0)+tag(70,0)+tag(281,1));
    const body=[entity('BLOCK',null,owner)+tag(100,'AcDbBlockBegin')+tag(2,register)+tag(70,0)+xyz(pt(0,0))+tag(3,register)+tag(1,'')];
    let x=0,y=0;
    const heading=()=>{
      body.push(text(pt(x,0),'MEASUREMENTS    /    mm',1.2*h,'Headings',false,0,owner));
      y=3*h;
    };
    heading();
    for(const row of [...schedule,...(reviews.length?[{id:'SITE',lines:reviews}]:[])]){
      const lines=row.lines.flatMap(v=>wrap(v,59));
      for(const [i,s] of lines.entries()){
        const split=y>Math.max(size,80*h);
        if(split){x+=70*h;heading();}
        if(!i||split)body.push(text(pt(x,y),row.id,h,'Headings',false,0,owner));
        body.push(text(pt(x+6*h,y),s,.9*h,'FieldNotes',false,0,owner));
        y+=1.75*h;
      }
      body.push(line(pt(x,y-h),pt(x+64*h,y-h),'Ruling',owner));
      y+=h;
    }
    blocks.push(body.join('')+entity('ENDBLK',null,owner)+tag(100,'AcDbBlockEnd'));
  }
  const area=span(bounds),left=area.left,right=Math.max(area.right,left+64*h);
  const title=wrap(scene.title||'Measured plan',(right-left)/h-32);
  const titleY=area.top-6*h;
  model.push(text(pt(left,titleY),'SITE SURVEY',1.55*h,'Headings'));
  title.forEach((s,i)=>model.push(text(pt(left+21*h,titleY-1.9*h*(title.length-1-i)),s,1.05*h,'Keys')));
  rule(pt(left,titleY+1.35*h),pt(right,titleY+1.35*h),'Headings');
  const subtitle=(scene.elevationTitle||'PLAN')+'    /    1:1 mm'+(scene.slab?'    /    FLOOR TO SLAB '+mm(scene.slab)+' mm':'')+(draft?'    /    DRAFT':'');
  model.push(text(pt(left,titleY+3.3*h),subtitle,h,'Headings'));
  let y=area.bottom+3*h;
  if(graphic.lines.length||graphic.arcs.length){
    model.push(text(pt(left,y),'Measure to inside face. Outer line is symbolic.',.82*h,'FieldNotes'));
    y+=2.6*h;
  }
  if(reviews.length||registerOwner){
    rule(pt(left,y-h),pt(right,y-h),'Headings');
    y+=1.2*h;
    model.push(text(pt(left,y),'FIELD NOTES    /    '+(draft?'DRAFT':'SURVEY'),h,'Headings'));
    y+=2*h;
    const counts=new Map();
    for(const v of reviews)counts.set(v,(counts.get(v)||0)+1);
    for(const [v,times] of counts){
      for(const s of wrap((times>1?times+'x  ':'')+v,(right-left)/h)){
        model.push(text(pt(left,y),s,.82*h,'FieldNotes'));y+=1.6*h;
      }
    }
    model.push(text(pt(left,y+.55*h),'Full details and gaps    /    INSERT  '+register,.83*h,'Headings'));
  }
  return assemble(layers,records,blocks,model,span(bounds),h,id);
}

function assemble(layers,records,blocks,model,b,h,id){
  const tableEntry=name=>{
    const [color,weight,rgb]=palette[name]||[7,25];
    return tag(0,'LAYER')+tag(5,id())+tag(330,'1')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbLayerTableRecord')+
      tag(2,layerName(name))+tag(70,0)+tag(62,color)+(rgb!=null?tag(420,rgb):'')+tag(6,'Continuous')+tag(370,weight)+tag(390,'13')+tag(347,'21');
  };
  let shell=DXF_TEMPLATE.replace('  3\ntxt\n','  3\nArial.ttf\n');
  function addTable(name,items){
    const start=shell.indexOf('  0\nTABLE\n  2\n'+name+'\n');
    const end=shell.indexOf('  0\nENDTAB\n',start);
    if(start<0||end<0)throw Error('Missing CAD table '+name);
    shell=shell.slice(0,start)+shell.slice(start,end).replace(/ 70\n(\d+)\n/,(_,n)=>tag(70,Number(n)+items.length))+items.join('')+shell.slice(end);
  }
  addTable('LAYER',[...layers].map(tableEntry));
  addTable('BLOCK_RECORD',records);
  const middle=pt((b.left+b.right)/2,(b.top+b.bottom)/2);
  const height=Math.max(1,b.bottom-b.top,(b.right-b.left)/1.34)*1.1;
  const lo=pt(b.left,b.bottom),hi=pt(b.right,b.top);
  const endBlocks=shell.indexOf('  0\nENDSEC\n',shell.indexOf('  2\nBLOCKS\n'));
  shell=shell.slice(0,endBlocks)+blocks.join('')+shell.slice(endBlocks);
  return shell.replace(/(\$EXTMIN\n) *10\n[^\n]+\n *20\n[^\n]+\n *30\n[^\n]+\n/,(_,k)=>k+xyz(lo))
    .replace(/(\$EXTMAX\n) *10\n[^\n]+\n *20\n[^\n]+\n *30\n[^\n]+\n/,(_,k)=>k+xyz(hi))
    .replace(/AcDbLayout\n  1\nModel\n[\s\S]*?(?=  0\n)/,r=>r.replace(/ 14\n[\s\S]*? 35\n[^\n]+\n/,xyz(lo,14)+xyz(hi,15)))
    .replace(/AcDbDimStyleTableRecord\n[\s\S]*?(?=  0\n)/,r=>r.replace(/ 40\n[^\n]+\n/,tag(40,h/2.5)).replace(/271\n\d+\n/,tag(271,3)).replace(/278\n\d+\n/,tag(278,46)))
    .replace(/AcDbViewportTableRecord\n[\s\S]*?(?=  0\n)/,r=>r.replace(/ 12\n[^\n]+\n 22\n[^\n]+\n/,tag(12,middle.x)+tag(22,-middle.y)).replace(/ 40\n[^\n]+\n/,tag(40,height)))
    .replace(/(\$HANDSEED\n\s*5\n)[^\n]+/,(_,k)=>k+id())
    .replace('  2\nENTITIES\n',()=>'  2\nENTITIES\n'+model.join(''));
}
