import {DXF_TEMPLATE,MODEL_OWNER} from './dxf-template.js';
import {arcExtrema,radiusFromRise} from './curves.js';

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
const palette={
  Wall:[7,50],WallFace:[7,35],Beam:[94,30,0x217549],Column:[7,40],
  FirePipe:[1,30,0xc22c38],Sprinkler:[1,30,0xc22c38],Duct:[144,30,0x147590],
  Grille:[144,25,0x11677a],ACPipe:[144,25,0x167e94],Sunrooof:[32,35,0xb37c22],
  Dimensions:[8,15,0x657884],Keys:[7,20],Leaders:[8,13,0x89979b],
  Ruling:[9,13,0xb0bdbd],Headings:[96,25,0x117063],FieldNotes:[7,18],
  Symbols:[1,25,0xc22c38],Review:[34,18,0xb25924],Shading:[7,0]
};
const codes={Beam:'B',Column:'C',FirePipe:'FP',ACPipe:'AP',Duct:'D',Grille:'G',Door:'DR',Window:'WN',Opening:'OP',Sprinkler:'S',Pipe:'P',PlumbingPipe:'PL',AC:'AC',WallFace:'F',Stair:'ST',Partition:'PT'};
const fill={Beam:0xd2ecd9,Column:0x303a3b,FirePipe:0xf9cdca,Duct:0xd9eef1,Grille:0xaddbdf};
function span(points){
  const limits={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
  for(const {x,y} of points){
    limits.left=Math.min(x,limits.left);limits.right=Math.max(x,limits.right);
    limits.top=Math.min(y,limits.top);limits.bottom=Math.max(y,limits.bottom);
  }
  return limits;
}
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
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
export function writeCad(scene,details){
  let handle=0x3000;
  const id=()=>(handle++).toString(16).toUpperCase();
  const layers=new Set(),model=[],blocks=[],records=[],occupied=[],bounds=[];
  const entity=(type,name,owner=MODEL_OWNER,rgb=null)=>{
    if(name)layers.add(name);
    return tag(0,type)+tag(5,id())+tag(330,owner)+tag(100,'AcDbEntity')+tag(8,name?'Field_'+name:'0')+(rgb!=null?tag(420,rgb):'');
  };
  const line=(a,b,layer,owner)=>entity('LINE',layer,owner)+tag(100,'AcDbLine')+xyz(a)+xyz(b,11);
  const rule=(a,b,layer='Ruling')=>{bounds.push(a,b);model.push(line(a,b,layer));};
  const circle=(p,r,layer)=>entity('CIRCLE',layer)+tag(100,'AcDbCircle')+xyz(p)+tag(40,r);
  function text(p,value,height,layer,center=false,angle=0,owner){
    const s=clean(value),w=width(s)*height;
    const dx=Math.abs(w*Math.cos(angle))+Math.abs(1.5*height*Math.sin(angle));
    const dy=Math.abs(w*Math.sin(angle))+Math.abs(1.5*height*Math.cos(angle));
    bounds.push(pt(p.x-(center?dx/2:0),p.y-dy),pt(p.x+(center?dx/2:dx),p.y+dy));
    return entity('TEXT',layer,owner)+tag(100,'AcDbText')+xyz(p)+tag(40,height)+tag(1,s)+tag(50,-angle*180/Math.PI)+
      tag(7,'Standard')+(center?tag(72,1)+xyz(p,11):'')+tag(100,'AcDbText')+(center?tag(73,2):'');
  }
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
  const winding=walls.reduce((v,w)=>v+w.start.x*w.end.y-w.end.x*w.start.y,0)<0?-1:1;
  const schedule=[],serial={};

  const edges=[];
  for(const path of scene.paths){
    if(path.layer==='Elevation'||path.center)continue;
    path.points.forEach((p,i)=>{
      if(i||path.closed)edges.push(span([p,path.points.at(i-1)]));
    });
  }
  // Native linear dimensions aligned with the wall with anonymous picture blocks for readers
  // which display the stored graphics instead of regenerating dimensions.
  function dimension(a,b,normal,gap,prefix,scale=1,fallback=false){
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
    if(!fallback&&(occupied.some(o=>intersects(o,box))||short&&edges.some(o=>intersects(o,box))))return false;
    occupied.push(box);
    const name='*D'+(records.length+1),owner=id();
    records.push(tag(0,'BLOCK_RECORD')+tag(5,owner)+tag(330,'9')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbBlockTableRecord')+
      tag(2,name)+tag(340,0)+tag(70,0)+tag(280,1)+tag(281,0));
    const body=[entity('BLOCK',null,owner)+tag(100,'AcDbBlockBegin')+tag(2,name)+tag(70,1)+xyz(pt(0,0))+tag(3,name)+tag(1,'')];
    const stroke=(p,q)=>{bounds.push(p,q);body.push(line(p,q,null,owner));};
    for(const [p,q] of [[a,A],[b,B]]){
      stroke(offset(p,normal,.45*font),offset(q,normal,.65*font));
      const d=pt(u.x+normal.x,u.y+normal.y);
      stroke(offset(q,d,-.43*font),offset(q,d,.43*font));
    }
    edges.push(span([A,B]),span([a,A]),span([b,B]));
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
    const opening=scene.notes.some(n=>n.feature?.wall===w.index&&['Door','Window','Opening'].includes(n.feature.kind));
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
  function marker(p,caption,away){
    const r=width(caption)*h*.54+.46*h;
    const test=(x,y)=>({left:x-r,right:x+r,top:y-h,bottom:y+h});
    let best,score=Infinity;
    for(let k=away?1:0;k<=9;k++){
      const delta=2.1*k*h;
      for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]){
        const x=p.x+delta*dx,y=p.y+delta*dy,box=test(x,y);
        if(occupied.some(o=>intersects(box,o)))continue;
        const cost=k+edges.some(o=>intersects(box,o))*4;
        if(cost<score){score=cost;best={x,y,box};}
        if(score===k)break;
      }
      if(score<=k)break;
    }
    if(!best){
      let y=p.y;
      while(occupied.some(o=>intersects(test(p.x,y),o)))y+=2.3*h;
      best={x:p.x,y,box:test(p.x,y)};
    }
    occupied.push(best.box);
    const q=pt(best.x,best.y);
    if(q.x!==p.x||q.y!==p.y){
      const dx=p.x-q.x,dy=p.y-q.y;
      const m=Math.min(r/Math.abs(dx),h/Math.abs(dy),1);
      rule(p,pt(q.x+dx*m,q.y+dy*m),'Leaders');
    }
    model.push(text(q,caption,h,'Keys',true));
  }
  // Dimensions for openings reference the actual jambs on the measured face.
  for(const n of features){
    const f=n.feature;
    if(!['Door','Window','Opening'].includes(f.kind))continue;
    const w=walls[f.wall],u=pt((w.end.x-w.start.x)/w.length,(w.end.y-w.start.y)/w.length);
    const a=offset(w.start,u,f.run),b=offset(w.start,u,f.run+f.span),normal=pt(winding*u.y,-winding*u.x);
    if(!dimension(a,b,normal,3*h,'',.85)&&!dimension(a,b,normal,10*h,'',.85))
      dimension(a,b,normal,13*h,'',.75,true);
  }
  for(const p of scene.paths.filter(p=>p.headPoint||p.feature?.pointOnly)){
    const c=p.center,r=.75*h;
    model.push(circle(c,r,'Symbols'));
    rule(pt(c.x-r,c.y),pt(c.x+r,c.y),'Symbols');
    rule(pt(c.x,c.y-r),pt(c.x,c.y+r),'Symbols');
  }
  for(const n of scene.notes){
    if(n.wallIndex!=null)continue;
    if(!n.feature){
      if(n.panel){
        const id='SR'+(serial.SR=(serial.SR||0)+1);
        marker(n.p,id,false);schedule.push({id,lines:[n.text]});
      }else model.push(text(n.p,n.text,Math.min(h,45),'FieldNotes'));
      continue;
    }
    const f=n.feature,{gaps,drop,opening}=details(n);
    const prefix=n.headIndex!=null?'S':n.outletIndex!=null?'G':codes[f.kind]||'X';
    const id=prefix+(serial[prefix]=(serial[prefix]||0)+1);
    const beam=drop!=null&&f.kind==='Beam';
    const caption=beam&&f.span>h*18&&f.width>=h*2.5?id+'   DROP '+mm(drop):id;
    marker(n.p,caption,!!opening||prefix==='S'||prefix==='C'||prefix==='G'||f.pointOnly);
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

  // Keep the register and site checks outside every measured path and front.
  const area=span(bounds);
  const tableX=area.right+6*h,top=area.top-1.5*h,wide=59*h;
  const headings=(x,y,title)=>{
    model.push(text(pt(x,y),title,h*1.2,'Headings'));
    rule(pt(x,y+h),pt(x+wide,y+h),'Headings');
  };
  const rowHeight=1.76*h;
  let x=tableX,y=top;
  const nextColumn=()=>{
    if(y!==top)x+=wide+5*h;
    headings(x,top,'MEASUREMENTS    /    mm');
    y=top+3.35*h;
  };
  if(schedule.length)nextColumn();
  const limit=top+Math.max(size+7*h,76*h);
  for(const row of schedule){
    const lines=[];
    for(const field of row.lines){
      const part=clean(field);
      if(lines.length&&width(lines.at(-1)+'   /   '+part)<59)lines[lines.length-1]+='   /   '+part;
      else lines.push(...wrap(part,59));
    }
    if(y>top+4*h&&y+lines.length*rowHeight>limit)nextColumn();
    model.push(text(pt(x,y),row.id,h,'Headings'));
    for(const [i,s] of lines.entries()){
      model.push(text(pt(x+5.3*h,y),s,i===0?.92*h:.85*h,'FieldNotes'));
      y+=rowHeight;
    }
    rule(pt(x,y-.92*h),pt(x+wide,y-.92*h));
    y+=1.04*h;
  }
  const reviews=scene.review||[];
  const draft=reviews.some(v=>/^DRAFT\b/.test(v))||scene.notes.some(n=>n.panel);
  if(reviews.length){
    const checks=reviews.flatMap(v=>wrap(v,69));
    for(const [i,s] of checks.entries()){
      if(!i||y>=limit){
        if(y+Math.min(checks.length+3,9)*rowHeight>=limit||i){x+=wide+5*h;y=top;}
        else if(y>top)y+=1.7*h;
        headings(x,y,'FIELD NOTES    /    '+(i?'CONTINUED':draft?'DRAFT':'SURVEY'));
        y+=3.2*h;
      }
      model.push(text(pt(x,y),s,.79*h,'FieldNotes'));y+=1.58*h;
    }
  }
  const title=clean(scene.title||'Measured plan');
  const titleY=top-6*h;
  const right=Math.max(x+wide,area.right);
  model.push(text(pt(area.left,titleY),'SUNROOOF    /    FIELD STUDIO',1.36*h,'Headings'));
  const titleLines=wrap(title,Math.max(18,(right-area.left)/h-46));
  titleLines.forEach((s,i)=>model.push(text(pt(area.left+36*h,titleY-1.7*h*(titleLines.length-i-1)),s,h,'Keys')));
  rule(pt(area.left,titleY+1.35*h),pt(right,titleY+1.35*h),'Headings');
  const planTitle='PLAN    /    1:1 mm'+(scene.slab?'    /    FLOOR TO SLAB '+mm(scene.slab)+' mm':'')+(draft?'    /    DRAFT':'');
  const available=(tableX-area.left)/h-2;
  model.push(text(pt(area.left,top),width(planTitle)<=available?planTitle:'PLAN    /    1:1 mm',h,'Headings'));
  return assemble(layers,records,blocks,model,span(bounds),h,id);
}

function assemble(layers,records,blocks,model,b,h,id){
  const tableEntry=name=>{
    const [color,weight,rgb]=palette[name]||[7,25];
    return tag(0,'LAYER')+tag(5,id())+tag(330,'1')+tag(100,'AcDbSymbolTableRecord')+tag(100,'AcDbLayerTableRecord')+
      tag(2,'Field_'+name)+tag(70,0)+tag(62,color)+(rgb!=null?tag(420,rgb):'')+tag(6,'Continuous')+tag(370,weight)+tag(390,'13')+tag(347,'21');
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
