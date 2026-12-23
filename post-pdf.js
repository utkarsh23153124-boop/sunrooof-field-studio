import {withSymbols} from './openings.js';
import {drawingOrder,exportDxf} from './model.js';

// A3 landscape, in typographic points. The plan is drawn at a uniform scale
// from the same measured coordinates as the DXF, independent of screen zoom.
const W=1190.55,H=841.89,M=36;
const mm=n=>Number(n.toFixed(3)).toString();
const normal=s=>String(s).replace(/₹/g,'INR ').replace(/→/g,' to ').replace(/≈/g,'~')
  .replace(/′/g,"'").replace(/″/g,'"').replace(/\s+/g,' ').trim();
const fills={SunkenSlab:0xede5fc,Beam:0xd4efdc,Column:0x222b2b,Duct:0xd8edef,FirePipe:0xfde3e0,Grille:0xaacecf,ACPipe:0xe1f1f2};
const pens={SunkenSlab:0x7953a2,Wall:0x172c2c,WallGraphic:0x546663,Column:0x232f2c,Beam:0x307054,Sunrooof:0x94642e,
  Duct:0x167385,ACPipe:0x167385,Grille:0x167385,FirePipe:0xc92f38,Sprinkler:0xc92f38,
  Leaders:0x697e79,Dimensions:0x36635b,Keys:0x224742,Symbols:0xbe2734};

export async function layoutPdf(lib,scene,scenePath){
  scene=withSymbols(scene);
  const {PDFDocument,StandardFonts,rgb,degrees}=lib;
  const doc=await PDFDocument.create();
  doc.setTitle(scene.title+' - SUNROOOF layout');doc.setAuthor('SUNROOOF Field Studio');
  const regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const color=n=>rgb((n>>16)/255,((n>>8)&255)/255,(n&255)/255);
  const ink=0x142e2c,green=0x07584c,light=0xeaf3ee,grey=0x516862,rule=0xcfddd5;
  const plot=exportDxf(scene,{lines:[],arcs:[],symbols:[],labels:[]});
  const unicode=[];
  const sizeOf=(s,size,font)=>{
    try{return font.widthOfTextAtSize(s,size);}catch{return Array.from(s).length*size;}
  };
  let page;
  function text(value,x,y,size=11,font=regular,pen=ink,max=W-M-x){
    const s=normal(value);
    if(!s)return;
    size*=Math.min(1,max/Math.max(1,sizeOf(s,size,font)));
    try{page.drawText(s,{x,y:H-y,size,font,color:color(pen)});}
    catch{
      // Preserve local-language site names and notes using device fonts.
      unicode.push({page,s,x,y,size,pen,max});
    }
  }
  function box(x,y,w,h,fill){
    page.drawRectangle({x,y:H-y-h,width:w,height:h,color:color(fill)});
  }
  function divider(x,y,w){box(x,y,w,.75,rule);}
  function sheet(caption){
    page=doc.addPage([W,H]);
    text('SUNROOOF',M,54,23,bold,ink);
    text('FIELD STUDIO    /    '+caption,205,52,10,bold,green);
    text(scene.title,518,53,17,bold,ink,450);
    box(W-M-142,31,142,29,0xffefc2);
    text('DRAFT    /    REVIEW',W-M-124,50,10,bold,0x674916);
    divider(M,73,W-2*M);
    divider(M,H-53,W-2*M);
    text('All dimensions in mm    /    Measure to the inside wall face    /    Do not scale this print',M,H-29,10,regular,grey);
    text('Verify clearances on site before installation.',W-345,H-29,10,bold,green);
    text(String(doc.getPageCount()).padStart(2,'0'),W-M-18,H-29,11,bold);
  }
  sheet('CEILING PLAN');
  const {left,top,right,bottom}=plot.bounds;
  const w=752,h=648;
  const scale=Math.min(w/(right-left),h/(bottom-top));
  const x0=M+13+(w-(right-left)*scale)/2-left*scale;
  const y0=H-110-(h-(bottom-top)*scale)/2+top*scale;
  const pos=p=>({x:x0+p.x*scale,y:y0-p.y*scale});
  const path=(d,pen,weight,fill)=>page.drawSvgPath(d,{x:x0,y:y0,scale,
    borderWidth:weight/scale,borderColor:color(pen),...(fill!=null?{color:color(fill)}:{})});
  for(const shape of drawingOrder(scene.paths)){
    if(shape.headPoint||shape.feature?.pointOnly)continue;
    const {layer,center,radius}=shape,pen=pens[layer]??0x465954;
    const fill=shape.closed?fills[layer]:null;
    if(center){
      page.drawCircle({...pos(center),size:radius*scale,borderColor:color(pen),borderWidth:.9,
        ...(fill!=null?{color:color(fill)}:{})});
    }else{
      const weight=layer==='Wall'?1.65:shape.outerFrame?1.7:layer==='Sunrooof'?.55:.95;
      path(scenePath(shape),pen,weight,fill);
    }
  }
  for(const arc of plot.arcs){
    const {start:a,end:b,radius:r}=arc;
    path('M '+a.x+' '+a.y+' A '+r+' '+r+' 0 0 '+(arc.rise<0?1:0)+' '+b.x+' '+b.y,pens.WallGraphic,.95);
  }
  for(const {c,r} of plot.symbols)page.drawCircle({...pos(c),size:r*scale,borderColor:color(pens.Symbols),borderWidth:1});
  for(const {a,b,layer} of plot.lines)page.drawLine({start:pos(a),end:pos(b),color:color(pens[layer]??grey),thickness:layer==='WallGraphic'?.95:.6});
  for(const {value,p,height,angle,center,layer} of plot.labels){
    const font=layer==='Keys'?bold:regular,size=height*scale*1.2;
    const s=normal(value),point=pos(p),len=sizeOf(s,size,font),c=Math.cos(angle),sn=Math.sin(angle);
    const x=point.x-(center?c*len/2+sn*size*.34:0),y=point.y+(center?sn*len/2-c*size*.34:0);
    try{page.drawText(s,{x,y,size,font,rotate:degrees(-angle*180/Math.PI),color:color(pens[layer]??ink)});}
    catch{text(s,point.x-len/2,H-point.y,size,font,ink,len);}
  }

  let x=840,y=110;
  const col=W-M-x;
  function space(n){
    if(y+n<=H-70)return;
    if(x+2*col+40<=W-M)x+=col+40;
    else{sheet('LAYOUT DETAILS');x=M;}
    y=110;
  }
  function lines(value,size=11,font=regular){
    const out=[];let line='';
    for(const word of normal(value).split(' ')){
      const next=line?line+' '+word:word;
      if(line&&sizeOf(next,size,font)>col-5){out.push(line);line=word;}
      else line=next;
    }
    if(line)out.push(line);
    return out;
  }
  function paragraph(value,size=11,font=regular,pen=grey){
    const rows=lines(value,size,font);
    if(rows.length<15)space(rows.length*(size+5)+5);
    for(const row of rows){space(size+5);text(row,x,y,size,font,pen,col);y+=size+5;}
    y+=5;
  }
  text('SUNROOOF PLACEMENT',x,y,11,bold,green);y+=28;
  paragraph(scene.review[0].split(' · ').slice(scene.review[0].startsWith('DRAFT')?2:1).join(' · ')||'Layout',17,bold,ink);
  paragraph('Floor to slab   '+mm(scene.slab)+' mm     /     '+scene.portions.length+' portion'+(scene.portions.length===1?'':'s'));
  for(const [i,{unit:u,gaps}] of scene.portions.entries()){
    space(145);
    box(x,y-8,col,28,light);
    text('SR'+(i+1)+'    '+u.code+'   /   '+u.finish,x+10,y+10,12,bold,green,col*.45);
    text(mm(u.w)+' × '+mm(u.h)+' mm',x+col*.54,y+10,12,bold,green,col*.45);
    y+=40;
    text('FRAME EDGE',x,y,9,bold,grey);text('REFERENCE',x+80,y,9,bold,grey);text('GAP (mm)',x+col-57,y,9,bold,grey);
    y+=19;
    for(const g of gaps){
      text(g.side,x,y);text(g.end?.label||'No reference',x+80,y,11,regular,ink,col-155);
      const n=g.end?mm(g.mm):'—';
      text(n,x+col-sizeOf(n,11,bold)-8,y,11,bold,green);
      divider(x,y+5,col);y+=19;
    }
    y+=10;
  }
  space(44);text('SITE REVIEW',x,y,10,bold,green);y+=20;
  for(const note of new Set(scene.review.slice(1)))paragraph(note);
  for(const item of unicode){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    ctx.font='48px sans-serif';
    canvas.width=Math.ceil(ctx.measureText(item.s).width)+8;canvas.height=84;
    ctx.font='48px sans-serif';ctx.fillStyle='#'+item.pen.toString(16).padStart(6,'0');ctx.fillText(item.s,3,57);
    const image=await doc.embedPng(canvas.toDataURL('image/png'));
    const k=Math.min(item.size/48,item.max/canvas.width);
    item.page.drawImage(image,{x:item.x,y:H-item.y-27*k,width:canvas.width*k,height:canvas.height*k});
  }
  return doc.save();
}
