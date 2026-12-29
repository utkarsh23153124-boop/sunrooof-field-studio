import {screenScale,labelTransform,viewSide,viewOrder} from './plan-view.js';
import {parseLength,formatLength,units as lengthUnits} from './model.js';
import {EditHistory} from './edit-history.js';
import {arcFrame} from './curves.js';
import {snapGuides} from './plan-measure.js';
import {translatedMarks} from './marked-areas.js';
export {markEditor} from './marked-areas.js';
// The private planner supplies the same panel and glazing geometry as the
// pre-layout. Keep coordinates in millimetres right up to the SVG transform.
const add=(parent,tag,attrs)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
  parent.append(el);
  return el;
};

const box=r=>({x:r.x,y:r.y,width:r.w,height:r.h});
const rectPath=r=>`M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`;
const line=(g,attrs)=>add(g,'path',{'vector-effect':'non-scaling-stroke',fill:'none',...attrs});
const corners=r=>[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]];
const inset=(r,d)=>({x:r.x+d,y:r.y+d,w:r.w-2*d,h:r.h-2*d});

// Mitred profile from the pre planner. Batch the lit faces and fine outlines
// so zooming a room with dozens of consoles stays responsive on a phone.
function moulding(g,outer,inner,edge,kind){
  const contour=t=>({x:outer.x+(inner.x-outer.x)*t,y:outer.y+(inner.y-outer.y)*t,
    w:outer.w+(inner.w-outer.w)*t,h:outer.h+(inner.h-outer.h)*t});
  const group=add(g,'g',{'data-moulding':kind});
  for(const [lo,hi,light,shade] of [[0,.33,.28,.18],[.33,.66,.1,.12],[.66,1,.18,.24]]){
    const a=corners(contour(lo)),b=corners(contour(hi));
    const face=i=>`M${a[i]}L${a[(i+1)%4]}L${b[(i+1)%4]}L${b[i]}Z`;
    add(group,'path',{d:face(0)+face(3),fill:'#fff',opacity:light});
    add(group,'path',{d:face(1)+face(2),fill:'#000',opacity:shade});
  }
  line(group,{d:[0,.5,1].map(t=>rectPath(contour(t))).join(''),stroke:edge,'stroke-width':.5,opacity:.5});
}
export function productView({panels,classicalConsoles},{classicalGrid,classicalGlazingBars}){
  // Generate the panel boundaries once for both the preview and the post DXF.
  function details(u){
    const bays=panels(u);
    const frames=[],glass=[],bars=[],lines=[];
    if(u.family==='CL'){
      const first=bays[0],last=bays.at(-1);
      const inner={x:first.x,y:first.y,w:last.x+last.w-first.x,h:last.y+last.h-first.y};
      frames.push({outer:u,inner,kind:'perimeter'});
      for(const c of classicalConsoles(u)){
        frames.push({outer:c.outer,inner:c.glass,kind:'console'});
        glass.push(c.glass);
        bars.push(...classicalGlazingBars(c.glass));
        lines.push(...classicalGrid(c.glass));
      }
    }else{
      glass.push(...bays);
      for(const q of bays){
        if(u.family==='MI'){
          const d=Math.min(q.w,q.h)*.035;
          frames.push({outer:inset(q,d),inner:inset(q,2*d),kind:'fluting'});
        }else{
          for(let i=1;i<14;i++){
            const x=q.x+i*q.w/14,y=q.y+i*q.h/14;
            lines.push(q.w>=q.h?{from:[x,q.y],to:[x,q.y+q.h]}:{from:[q.x,y],to:[q.x+q.w,y]});
          }
        }
      }
    }
    return {bays,frames,glass,bars,lines};
  }
  function drawing(frame,units,catalog){
    const origin=frame.world({x:0,y:0});
    const group=document.createElementNS('http://www.w3.org/2000/svg','g');
    group.setAttribute('transform',`translate(${origin.x} ${origin.y}) rotate(${frame.angle})`);
    group.setAttribute('pointer-events','none');
    group.setAttribute('data-products','');
    add(group,'defs',{}).innerHTML=`
      <linearGradient id="product-glow" x1=".1" y1="0" x2=".85" y2="1">
        <stop offset="0" stop-color="#e8e7df"/><stop offset=".22" stop-color="#fffdf8"/>
        <stop offset=".62" stop-color="#fffcf4"/><stop offset="1" stop-color="#f2e1c1"/>
      </linearGradient>
      <linearGradient id="product-reveal">
        <stop offset="0" stop-color="#3f2b19" stop-opacity=".28"/><stop offset=".05" stop-color="#735e43" stop-opacity="0"/>
        <stop offset=".95" stop-color="#735e43" stop-opacity="0"/><stop offset="1" stop-color="#3f2b19" stop-opacity=".22"/>
      </linearGradient>
      <pattern id="product-flutes" width="14" height="14" patternUnits="userSpaceOnUse">
        <path d="M1 0V14" stroke="#705740" stroke-width="3" opacity=".17"/>
      </pattern>
      <pattern id="product-flutes-h" width="14" height="14" patternUnits="userSpaceOnUse">
        <path d="M0 1H14" stroke="#705740" stroke-width="3" opacity=".17"/>
      </pattern>`;
    const paths=[],panels3d=[];
    const path=(pts,closed=false)=>paths.push({layer:'Sunrooof',closed,points:pts.map(([x,y])=>frame.world({x,y}))});
    for(const u of units){
      const colour=catalog.designs.find(d=>d.code===u.family).colours.find(c=>c.code===u.finish);
      const finish=colour.swatch,edge=`color-mix(in srgb, ${finish} 55%, #000)`;
      const g=add(group,'g',{'aria-label':u.code+' · '+colour.name+' · '+u.consoles+' panels','data-family':u.family});
      const {bays,frames,glass,bars,lines}=details(u);
      const drop=catalog.designs.find(d=>d.code===u.family).installationDrop;
      panels3d.push({unit:{...u},finish,drop,bays,frames,glass,bars,lines});
      add(g,'rect',{...box(u),fill:'#30291e',opacity:.17,transform:'translate(12 24)',rx:8});
      add(g,'rect',{...box(u),fill:finish,stroke:edge,'stroke-width':1.2,'vector-effect':'non-scaling-stroke','data-unit':u.code,'data-colour':u.finish});
      for(const q of glass)add(g,'rect',{...box(q),fill:'url(#product-glow)',stroke:edge,'stroke-width':.55,'vector-effect':'non-scaling-stroke','data-panel':''});
      for(const q of glass)add(g,'rect',{...box(q),fill:'url(#product-reveal)'});
      if(u.family==='MI')add(g,'path',{d:glass.map(rectPath).join(''),fill:u.rotated?'url(#product-flutes-h)':'url(#product-flutes)'});
      for(const f of frames){
        if(f.kind==='fluting')line(g,{d:rectPath(f.outer)+rectPath(f.inner),stroke:edge,'stroke-width':.45,opacity:.4,'data-detail':'MI'});
        else moulding(g,f.outer,f.inner,edge,f.kind);
      }
      if(bars.length)add(g,'path',{d:bars.map(rectPath).join(''),fill:finish,'data-glazing-bars':''});
      if(lines.length)line(g,{d:lines.map(l=>`M${l.from}L${l.to}`).join(''),stroke:edge,'stroke-width':.5,opacity:u.family==='CL'?.58:.45,'data-detail':u.family});
      for(const r of [...bays,...frames.filter(f=>f.kind==='fluting').map(f=>f.outer),...frames.filter(f=>f.kind!=='perimeter'||bays.length>1).map(f=>f.inner)])path(corners(r),true);
      for(const l of lines)path([l.from,l.to]);
    }
    return {group,paths,panels3d,origin,angle:frame.angle};
  }
  return drawing;
}

const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
function button(text,run,cls){
  const b=el('button',text,cls);b.type='button';b.onclick=run;return b;
}
const centre=u=>({x:u.x+u.w/2,y:u.y+u.h/2});
const title=d=>d.name;
const hit=(u,p)=>p.x>=u.x&&p.x<=u.x+u.w&&p.y>=u.y&&p.y<=u.y+u.h;
// A second tap at a stacked point should reach the frame behind the preview.
export function frameAtTap(units,p,active){
  const stack=[];
  for(let i=units.length-1;i>=0;i--)if(hit(units[i],p))stack.push(i);
  return stack.length?stack[(stack.indexOf(active)+1)%stack.length]:-1;
}

// Keep dimensions in the measured wall frame, including when the room
// itself is drawn at an angle. Short gaps stay readable in the four cells.
function paintDimensions(board,frame,u,dimensions,invalid,measure,edit){
  board.querySelector('[data-layout-gaps]')?.remove();
  const p=frame.world({x:0,y:0}),scale=screenScale(board.getScreenCTM());
  if(!scale)return;
  const outline=invalid?'#b13625':'#006b60';
  const group=add(board,'g',{'data-layout-gaps':'','pointer-events':'none',transform:'translate('+p.x+' '+p.y+') rotate('+frame.angle+')'});
  add(group,'rect',{...box(u),fill:invalid?'#ff44222b':'none',stroke:outline,'stroke-width':2,'vector-effect':'non-scaling-stroke'});
  const occupied=[];
  const paired=dimensions.some(g=>g.paired);
  const viewport=paired&&board.ownerSVGElement.getBoundingClientRect();
  const matrix=paired&&group.getScreenCTM();
  const labels=add(group,'g',{});
  // Reserve the existing single labels first. Paired labels can move to
  // parallel dimension lines, but the measured endpoints never move.
  for(const g of [...dimensions].sort((a,b)=>Number(!!a.paired)-Number(!!b.paired))){
    if(!g.end)continue;
    const a=g.start,b=g.end;
    const object=b.kind==='object';
    const colour=object&&!invalid?'#185370':outline;
    const span=scale*g.mm,vertical=g.side==='Top'||g.side==='Bottom';
    const segment=(from,to)=>line(group,{d:'M'+from.x+' '+from.y+'L'+to.x+' '+to.y,stroke:colour,'stroke-dasharray':'4 3','stroke-width':1.25});
    if(!g.paired||!object)segment(a,b);
    for(const q of [a,b])add(group,'circle',{cx:q.x,cy:q.y,r:2.6/scale,fill:colour});
    const target=b.portion!=null?'F'+(b.portion+1):b.label;
    const compact=g.paired&&viewport.width<=360;
    const label=(g.paired?(compact?target.replace(/ #\d+$/,'')+' ':target+' · '):'')+measure(g.mm);
    // A horizontal label fits short top and bottom runs without covering
    // the frame or the wall. Narrower gaps stay in the readings panel.
    const short=span<(vertical?48:16)+label.length*6.5;
    const portion=g.end.portion!=null;
    if(!g.paired&&!portion&&short&&(!vertical||span<27))continue;
    const width=label.length*(g.paired?6.1:6.6)+12;
    let cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
    // Paired captions stay horizontal on screen on a quarter turn.
    const turn=g.paired?board.viewPose.rotation%180!==0:vertical&&!short;
    const hx=turn?17:width/2,hy=turn?width/2:17;
    // A resize grip must stay visible and tappable even on a very small phone.
    const mark=frame.regions?.find(r=>u.x>=r.x-1e-6&&u.y>=r.y-1e-6&&u.x+u.w<=r.x+r.w+1e-6&&u.y+u.h<=r.y+r.h+1e-6);
    let overlaps=()=>false;
    if(mark&&board.querySelector('[data-mark-grip]')){
      const xs=[mark.x,mark.x+mark.w/2,mark.x+mark.w],ys=[mark.y,mark.y+mark.h/2,mark.y+mark.h];
      overlaps=(x0,y0)=>xs.some((x,i)=>ys.some((y,j)=>(i!==1||j!==1)&&
        Math.abs(x-x0)*scale<hx+9&&Math.abs(y-y0)*scale<hy+9));
      if(!g.paired&&overlaps(cx,cy)){
        if(!portion)continue;
        const shift=(vertical?width/2+14:30)/scale;
        const to=[-shift,shift].map(t=>vertical?{x:cx+t,y:cy}:{x:cx,y:cy+t}).find(p=>!overlaps(p.x,p.y));
        if(!to)continue;
        line(group,{d:'M'+cx+' '+cy+'L'+to.x+' '+to.y,stroke:colour,'stroke-width':1});
        cx=to.x;cy=to.y;
      }
    }
    if(g.paired){
      const sign=g.side==='Right'||g.side==='Bottom'?1:-1;
      const shift=vertical?2*hx+4:2*hy+4;
      const along=vertical?hy:hx;
      const extend=sign*Math.max(0,along+3-span/2);
      const fits=(x,y)=>{
        // Keep the middle of even a tiny frame free for a tap or drag.
        if(Math.abs(u.x+u.w/2-x)*scale<hx+8&&Math.abs(u.y+u.h/2-y)*scale<hy+8)return false;
        if(overlaps(x,y)||occupied.some(r=>Math.abs(r.x-x)*scale<hx+r.hx+2&&Math.abs(r.y-y)*scale<hy+r.hy+2))return false;
        const sx=matrix.a*x+matrix.c*y+matrix.e,sy=matrix.b*x+matrix.d*y+matrix.f;
        const dx=(Math.abs(matrix.a)*hx+Math.abs(matrix.c)*hy)/scale;
        const dy=(Math.abs(matrix.b)*hx+Math.abs(matrix.d)*hy)/scale;
        return sx-dx>=viewport.left&&sx+dx<=viewport.right&&sy-dy>=viewport.top&&sy+dy<=viewport.bottom;
      };
      let pos;
      const stacked=vertical!==turn;
      const offsets=object&&!stacked?[shift,-shift,0,2*shift,-2*shift]:[0,-shift,shift,-shift*.88,shift*.88,-shift/2,shift/2];
      const slides=stacked?[0,-sign*19,sign*19,-sign*38,sign*38]:[extend,0,-extend,sign*24,sign*48];
      for(const offset of offsets){
        for(const slide of slides){
          const x=cx+(vertical?offset:slide)/scale,y=cy+(vertical?slide:offset)/scale;
          if(fits(x,y)){pos={x,y};break;}
        }
        if(pos)break;
      }
      if(!pos){if(object)segment(a,b);continue;}
      const from=vertical?{x:pos.x,y:a.y}:{x:a.x,y:pos.y};
      const to=vertical?{x:pos.x,y:b.y}:{x:b.x,y:pos.y};
      if(object||from.x!==a.x||from.y!==a.y){
        segment(from,to);
        line(group,{d:'M'+a.x+' '+a.y+'L'+from.x+' '+from.y+'M'+b.x+' '+b.y+'L'+to.x+' '+to.y,stroke:colour,opacity:.65,'stroke-width':1});
      }
      const slide=vertical?pos.y-cy:pos.x-cx;
      if(Math.abs(slide)*scale>span/2)segment(slide*sign>0?to:from,pos);
      cx=pos.x;cy=pos.y;
    }
    occupied.push({x:cx,y:cy,hx,hy});
    const mid=add(labels,'g',{'data-gap-reference':b.kind,transform:'translate('+cx+' '+cy+') '+labelTransform(turn?-90:0,board.viewPose,frame.angle)+' scale('+(1/scale)+')'});
    if(edit){
      const side=sideNames.indexOf(g.side);
      mid.setAttribute('data-edit-product-gap',g.side);
      if(portion)mid.setAttribute('data-to-portion',g.end.portion+1);
      mid.setAttribute('tabindex','0');
      mid.setAttribute('role','button');
      mid.setAttribute('aria-label','Edit '+viewSide(g.side,board.viewPose)+' gap to '+b.label+', '+measure(g.mm));
      const pad=vertical&&!turn?Math.min(17,Math.max(10,span/2-14)):17;
      add(mid,'rect',{x:-width/2,y:-pad,width,height:2*pad,fill:'transparent','pointer-events':'all'});
      mid.addEventListener('editgap',()=>edit(side,b.kind));
      mid.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();edit(side,b.kind);}
      };
    }
    add(mid,'rect',{x:-width/2,y:-10,width,height:20,rx:5,fill:object?'#eef7fc':'white',stroke:object?'#9fc5da':'#b5d6cb'});
    add(mid,'text',{'text-anchor':'middle',y:4,'font-weight':650,'font-size':11,fill:colour}).textContent=label;
  }
  group.append(labels);
}

// Same scale for each choice, so a change in position or coverage is visible.
export function layoutMap(frame,units,scenePath){
  const map=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const {L,W}=frame.room,pad=Math.max(L,W)*.025;
  map.setAttribute('aria-hidden','true');
  map.setAttribute('viewBox',[-pad,-pad,L+2*pad,W+2*pad].join(' '));
  const outline=scenePath({points:frame.edges.map(e=>e.start),
    bulges:frame.edges.map(e=>2*e.rise/e.length),closed:true});
  line(map,{d:outline,stroke:'currentColor','stroke-width':1,opacity:.6});
  for(const r of frame.regions||[])line(map,{d:rectPath(r),stroke:'currentColor','stroke-dasharray':'2 1'});
  for(const u of units)add(map,'rect',{...box(u),fill:'currentColor',opacity:.85});
  return map;
}

export function gapInspector(ctx){
  const {board,frame,panel,state,geometry,measure}=ctx;
  const root=el('section',null,'layout-readings');
  const quick=el('section',null,'frame-position');
  const header=el('div',null,'portion-head'),cells=el('div',null,'layout-cells');
  const gapTitle=el('div',null,'wall-title'),fields=el('form',null,'wall-fields');
  const tools=el('div',null,'position-tools');
  quick.append(header,gapTitle,fields,tools);
  panel.querySelector(state.marked?'.frame-actions':'.design-history').after(quick);
  quick.hidden=true;
  const details=el('details'),clear=el('summary'),list=el('div',null,'layout-distances');
  const edgeRow=el('div',null,'near-edges');
  fields.after(edgeRow);
  details.append(clear,list);root.append(cells,details);
  panel.append(root);root.hidden=true;
  let shown;
  const editable=state.mode!=='approved';
  const working={...frame,previewSlabs:true,underBeams:ctx.underBeams,underDucts:true};
  function applyMove(next,active,follow=true){
    if(state.editing)return state.changeDraft(next,active);
    const patch=state.marked&&follow?{regions:translatedMarks(frame,shown.units,next).regions}:{};
    state.redo({...patch,[state.mode==='size'?'manual':'adjusted']:next,active,editing:null,family:next[0].family,selectedByUser:true});
  }
  function edit(side,refs=shown.refs){
    if(state.editing?.inspecting)return;
    const {units,index}=shown;
    editProductGap(ctx,working,units,index,refs,side,applyMove);
  }
  const launch=button('Centre & gaps',()=>openAlignment(ctx,shown),'open-centre');
  if(editable){
    const turn=button('Rotate 90°',()=>state.rotateFrame?.(),'rotate-frame');
    turn.title='Rotate selected frame (R)';
    tools.append(turn,launch,button('Move & align',state.openPosition,'open-position'));
    state.rotateFrame=()=>{if(shown)state.turnSuggestion(shown.units,shown.index);};
  }
  let orientation=board.viewPose;
  state.clearReadings=()=>{
    shown=state.gapPreview=null;
    root.hidden=quick.hidden=true;
    board.querySelector('[data-layout-gaps]')?.remove();
  };
  state.repaint=()=>{
    if(orientation!==board.viewPose){
      orientation=board.viewPose;
      state.orientManual?.();
      state.alignment?.orient();
      if(shown)return showReadings(shown.units,shown.index,shown.level,shown.invalid);
    }
    if(state.resizingArea){board.querySelector('[data-layout-gaps]')?.remove();return;}
    if(state.alignment){state.alignment.paint();return;}
    if(state.gapPreview){
      const {units,index}=state.gapPreview;
      const {dimensions}=geometry.placementGuides(frame,units,index);
      paintDimensions(board,frame,units[index],dimensions,false,measure);
      board.querySelector('[data-layout-gaps] > rect')?.setAttribute('data-gap-preview','');
      return;
    }
    if(state.deselected&&!state.editing){
      board.querySelector('[data-layout-gaps]')?.remove();
      return;
    }
    if(shown)paintDimensions(board,frame,shown.u,shown.dimensions,shown.invalid,measure,
      editable&&!state.picking&&!state.editing?.inspecting?
        (i,kind)=>edit(i,kind==='wall'?shown.wallRefs:shown.refs):null);
  };
  return showReadings;
  function showReadings(units,index,level,invalid=false){
    orientation=board.viewPose;
    state.gapPreview=null;
    root.hidden=quick.hidden=false;
    tools.hidden=!editable||!!state.editing;
    const u=units[index],data=geometry.productGaps({...frame,underDucts:true,underBeams:true,top:level.top},units,index);
    const objectRefs=new Map();
    const {refs,wallRefs,nearest:guides,dimensions}=geometry.placementGuides(frame,units,index,objectRefs);
    shown={units,index,u,refs,wallRefs,level,dimensions,invalid};state.repaint();
    edgeRow.replaceChildren();
    for(const [i,g] of guides.entries()){
      if(g.end?.kind!=='object')continue;
      const text=g.end.portion!=null?'Gap '+(index+1)+' ↔ '+(g.end.portion+1)+' · '+measure(g.mm):
        viewSide(g.side,orientation)+' · '+g.end.label+' · '+measure(g.mm);
      const item=state.mode==='approved'?el('span',text):button(text+'  ›',()=>edit(i));
      item.style.order=viewOrder(g.side,orientation);
      edgeRow.append(item);
    }
    const heading=el('strong',u.cols&&u.rows?u.cols+' × '+u.rows+' · '+u.code:u.code);
    header.replaceChildren();
    if(units.length>1){
      const select=el('select');select.setAttribute('aria-label','Show gaps for portion');
      units.forEach((v,i)=>select.add(new Option('Frame '+(i+1)+' · '+v.code,String(i))));
      select.value=String(index);
      select.onchange=()=>{
        if(state.editing)return state.inspectDraft(Number(select.value));
        state.selectTarget(true,true);state.focusUnit(Number(select.value));
      };
      header.append(select);
    }else header.append(heading);
    const across=viewOrder('Left',orientation)>1;
    header.append(el('span',measure(across?u.h:u.w)+' × '+measure(across?u.w:u.h)));
    cells.replaceChildren();
    const markRefs=data.margins?geometry.alignmentReferences(frame,units,index,'mark'):null;
    gapTitle.replaceChildren(el('strong',editable?'Set an exact wall gap':'Wall gaps'));
    wallInputs(ctx,fields,working,units,index,data.walls,wallRefs,editable&&!state.editing?.inspecting,applyMove);
    cells.hidden=!markRefs;
    for(const [i,g] of data.walls.entries()){
      if(markRefs){
        const cell=el('div');
        cell.style.order=viewOrder(g.side,orientation);
        cell.append(el('small',viewSide(g.side,orientation)));
        const text='Mark '+measure(data.margins[i]);
        const mark=editable?button(text,()=>edit(i,markRefs),'gap-mark'):el('small',text);
        mark.setAttribute('aria-label',viewSide(g.side,orientation)+' '+text);
        cell.append(mark);
        cells.append(cell);
      }
    }
    const fit=data.fit;
    const closest=fit.outside?'Outside W'+(fit.beyond+1)+' by '+measure(fit.outside):
      'Nearest wall W'+(fit.wall+1)+' · '+measure(fit.mm);
    const first=data.objects[0];
    const format=o=>o.vertical!=null?measure(o.vertical)+' below':measure(o.mm);
    clear.textContent=(first?first.name+' · '+format(first):closest)+' · All gaps';
    list.replaceChildren(el('small',editable?'Tap an underlined gap to move the frame. Diagonal and height checks are read-only.':'Distances from the approved frame.'));
    if(first)list.append(el('strong',closest));
    const row=(name,value,side,targets)=>{
      const item=el('div');
      const number=editable&&side>=0?button(value,()=>edit(side,targets)):el('strong',value);
      number.setAttribute('aria-label',name+' '+value);
      item.append(el('span',name),number);list.append(item);
    };
    // A shortest distance is only editable when it is also a directional
    // reading. Never turn a diagonal or vertical clearance into a side gap.
    for(const o of data.objects){
      const key=o.name.replace(/ on W\d+/,'').replace(/^(Portion \d+) · .+$/,'$1');
      const match=objectRefs.get(key);
      if(o.vertical==null&&match&&Math.abs(match.mm-o.mm)<1e-6){
        const targets=refs.slice();targets[match.side]=match.ref;
        row(o.name,format(o),match.side,targets);
      }else row(o.name,format(o));
    }
    list.append(el('strong','Shortest distance to each wall'));
    for(const g of data.wallDistances){
      const side=data.walls.findIndex(w=>w.wall===g.wall&&Math.abs(w.mm-g.mm)<1e-6);
      row('W'+(g.wall+1),measure(g.mm),side,wallRefs);
    }
    return data;
  };
}

export function sizePicker({panel,geometry,catalog,engine,colours,measure,family,onPick,close,state,parse,unit,board}){
  const section=el('section',null,'size-picker'),choices=el('div',null,'size-results');
  const byGrid=state.picker==='grid';
  const head=el('div',null,'picker-head');
  head.append(el('strong',byGrid?'Choose columns × rows':'Available space'));
  if(close)head.append(button('Cancel',close));
  section.append(head);
  const filters={family,colours};
  const note=el('small');
  note.setAttribute('role','status');
  const read=(field)=>{
    if(!field?.value.trim())return;
    let mm;
    try{mm=parse(field);}catch{}
    return mm>0&&Number.isFinite(mm)?mm:NaN;
  };
  let width,length,input;
  const vertical=()=>Math.round((state.frame.angle+board.viewPose.rotation)/90)%2!==0;
  function update(){
    const w=read(width),h=read(length);
    choices.replaceChildren();
    if(Number.isNaN(w)||Number.isNaN(h)){
      note.textContent='Enter a size above zero.';return;
    }
    const rotated=!byGrid&&vertical();
    const matches=geometry.placementChoices(catalog,engine,{...filters,width:rotated?h:w,length:rotated?w:h,query:input?.value,preferRotated:rotated});
    note.textContent=!matches.length?'No matching size. Try another size or design.':
      byGrid?'Tap a design to place it.':'Outer frame included. Largest fit first.';
    for(const {design,size,spec,w,h} of matches){
      const across=spec.rotated!==rotated;
      const b=button('',()=>onPick(spec));
      b.dataset.size=size.code;
      const icon=el('span',null,'size-grid');
      icon.style.gridTemplateColumns='repeat('+(across?size.rows:size.cols)+',1fr)';
      for(let i=0;i<size.consoles;i++)icon.append(el('i'));
      const description=el('span');
      description.append(el('strong',title(design)+' · '+size.cols+' × '+size.rows),
        el('small',measure(rotated?h:w)+' × '+measure(rotated?w:h)+' · '+size.code+(across?' ↻':'')));
      b.append(icon,description,el('span','›'));choices.append(b);
    }
    choices.scrollTop=0;
  }
  if(byGrid){
    const sizes=catalog.designs.filter(d=>!family||family===d.code).flatMap(d=>d.sizes);
    const grid=el('div',null,'panel-grid'),value=el('output');
    const cols=Math.max(...sizes.map(s=>s.cols)),rows=Math.max(...sizes.map(s=>s.rows));
    grid.style.setProperty('--cols',cols);
    const cells=[];
    function choose(size){
      filters.grid=size;
      value.textContent=size.cols+' × '+size.rows;
      for(const cell of cells){
        cell.button.classList.toggle('lit',cell.x<=size.cols&&cell.y<=size.rows);
        cell.button.setAttribute('aria-pressed',String(cell.x===size.cols&&cell.y===size.rows));
      }
      update();
    }
    for(let y=1;y<=rows;y++)for(let x=1;x<=cols;x++){
      const size=sizes.find(s=>s.cols===x&&s.rows===y);
      const b=button('',()=>choose(size));
      b.setAttribute('aria-label',x+' × '+y);b.title=x+' × '+y;b.disabled=!size;
      cells.push({x,y,button:b});grid.append(b);
    }
    head.insertBefore(value,head.children[1]||null);
    section.append(grid);
    choose(sizes.find(s=>s.cols===4&&s.rows===2)||sizes[0]);
  }else{
    let wasVertical=vertical();
    state.orientManual=()=>{
      if(!section.isConnected||vertical()===wasVertical)return;
      wasVertical=vertical();
      [width.value,length.value]=[length.value,width.value];
      update();
    };

    const fields=el('div',null,'size-fields');
    function field(label){
      const wrap=el('label'),box=el('input');
      box.inputMode='decimal';box.oninput=update;
      wrap.append(el('span',label),box);fields.append(wrap);
      return box;
    }
    width=field('Left to right');length=field('Top to bottom');
    const search=el('details',null,'size-search');
    input=el('input');input.type='search';input.placeholder='4 × 3, MI4C, Green…';
    input.setAttribute('aria-label','Search panel size or design');
    input.oninput=update;
    search.append(el('summary','Search by code or design'),input);
    section.append(fields,search);
    section.onkeydown=e=>{
      if(e.key==='Enter'&&e.target.tagName==='INPUT'){
        e.preventDefault();choices.querySelector('button')?.focus();
      }
    };
    update();
  }
  section.append(note,choices);
  panel.append(section);
  return section;
}
// A pending move owns a preview only. No draft, quote or CAD actions are
// available until the exact catalogue footprint passes the placement rules.
// Collapsing the suggestion panel can shorten the page and push the sticky
// drawing away from the pointer. Preserve its scroll range until release.
function holdPanel(panel){
  const prior=panel.style.minHeight;
  panel.style.minHeight=panel.offsetHeight+'px';
  return ()=>{panel.style.minHeight=prior;};
}

// The size picker and clipboard must respect the same clearances.
export function findProductSpace(frame,params,base,u,accept){
  const x0=params.wallGap,y0=params.wallGap;
  const xs=[u.x,x0,frame.room.L-x0-u.w],ys=[u.y,y0,frame.room.W-y0-u.h];
  for(const o of [...base,...frame.obstacles].slice(0,12)){
    const gap=o.code?params.portionGap:Math.max(params.obstacleGap,o.gap||0);
    xs.push(o.x-u.w-gap,o.x+o.w+gap);ys.push(o.y-u.h-gap,o.y+o.h+gap);
  }
  let tries=0;
  for(const x of new Set(xs))for(const y of new Set(ys)){
    if(x<x0-1e-6||y<y0-1e-6||x+u.w>frame.room.L-x0+1e-6||y+u.h>frame.room.W-y0+1e-6)continue;
    if(++tries>64)return;
    const candidate={...u,x,y};
    if(accept(candidate))return candidate;
  }
}

// A saved layout is still useful as a visual reference after a survey change.
// Keep it read-only until a checked replacement is explicitly accepted.
export function savedFit({settings,frame,catalog,engine,geometry,params,underBeams,checkAreas}){
  const units=settings.restore.map(u=>geometry.exactProduct(catalog,engine,u,centre(u)));
  const working={...frame,previewSlabs:true,underBeams,underDucts:true};
  const conflicts=[];
  geometry.placementIssues(working,units,params,conflicts);
  const issue=checkAreas(frame.regions,units).issues[0];
  if(!issue)return null;
  const index=conflicts[0]?.index??0;
  function adjust(){
    return geometry.suggestAdjustment(working,units,params,conflicts.map(c=>c.index),next=>{
      const marks=translatedMarks(frame,units,next);
      return !marks.error&&!checkAreas(marks.regions,next).issues.length;
    });
  }
  return {units,conflicts,issue,index,adjust};
}

export function highlightFit(group,units,conflicts,index){
  const style={stroke:'#b42318','stroke-width':2.5,fill:'#ee41281f','vector-effect':'non-scaling-stroke'};
  const overlay=add(group,'g',{'data-fit-conflict':'','pointer-events':'none'});
  for(const i of new Set([index,...conflicts.map(c=>c.index)]))
    add(overlay,'rect',{...box(units[i]),...style});
  for(const o of new Set(conflicts.map(c=>c.obstacle))){
    if(o.center)add(overlay,'circle',{cx:o.center.x,cy:o.center.y,r:o.radius,...style});
    else if(o.segment){
      const [a,b]=o.segment;
      line(overlay,{...style,d:'M'+a.x+' '+a.y+'L'+b.x+' '+b.y});
      add(overlay,'circle',{cx:b.x,cy:b.y,r:40,...style});
    }else{
      const p=o.edges[0].start;
      let d='M'+p.x+' '+p.y;
      for(const e of o.edges){
        if(e.rise){
          const r=arcFrame(e).radius;
          d+='A'+r+' '+r+' 0 0 '+(e.rise<0?1:0)+' ';
        }else d+='L';
        d+=e.end.x+' '+e.end.y;
      }
      add(overlay,'path',{...style,d:d+'Z'});
    }
  }
}

export function fitPanel(panel,fit,measure,edit,fresh,checkObject){
  const {units,conflicts,issue,index}=fit;
  const card=el('section',null,'fit-fix');
  const note=el('p',null,'fit-note');
  note.setAttribute('role','status');
  const first=conflicts[0];
  const headline=first?units[index].code+' is too close to '+first.obstacle.name:'Adjust the saved layout';
  const intro=first?'Keep '+measure(first.gap)+' clear of the highlighted '+first.obstacle.name+'.':issue;
  const auto=button('Auto Adjust',()=>{
    const next=fit.adjust();
    if(next)edit(next);
    else{
      note.textContent='No clear position found for this size. Move manually or choose a smaller frame.';
      note.classList.add('error');
    }
  },'primary');
  const moves=el('div',null,'fit-moves');
  moves.append(auto,button('Move Manually',()=>edit(units)));
  const restart=button('Start Fresh',fresh,'fit-fresh');
  note.textContent='Your saved layout stays unchanged until you place a new one.';
  card.append(el('strong',headline),el('p',intro),moves,restart,note);
  if(first?.sourceIndex!=null)
    card.append(button('Check '+first.obstacle.name+' measurement',()=>checkObject(first.sourceIndex),'fit-check'));
  panel.append(card);
}

export function manualEditor(ctx){
  const {state,panel,frame,catalog,engine,geometry,params,underBeams,minimum,slab,measure,
    settings,showProduct,showGaps,board}=ctx;
  const design=code=>catalog.designs.find(d=>d.code===code);
  const rebuild=u=>geometry.exactProduct(catalog,engine,{...u,finish:state.colours[u.family]||u.finish},centre(u));
  const base=(state.adjusted||state.manual).map(rebuild);
  let list=base.slice(),index=Math.min(settings.active??0,Math.max(0,base.length-1));
  let editing=false,press,check;
  let selected=-1,adding=false,picker,scrollTop=0,choiceTop=0;
  const controls=el('div',null,'manual-controls');
  const actions=el('div',null,'size-actions'),message=el('p');
  message.setAttribute('role','status');
  controls.append(actions,message);panel.querySelector('.frame-actions').after(controls);
  const working={...frame,previewSlabs:true,underBeams,underDucts:true};
  const validate=()=>{
    const marks=translatedMarks(frame,base,list);
    const result=geometry.checkExact({...working,regions:marks.regions},list,params,slab,design(list[0].family).installationDrop,minimum);
    if(marks.error)result.issues.unshift(marks.error);
    if(state.marked)state.draftRegions=marks.regions;
    if(state.addRegions){
      const u=list[index];
      if(state.addRegions.length>=200)result.issues.push('This room already has 200 areas.');
      else if(state.addRegions.some(b=>u.x<b.x+b.w-1e-6&&u.x+u.w>b.x+1e-6&&u.y<b.y+b.h-1e-6&&u.y+u.h>b.y+1e-6))
        result.issues.push('Move the frame outside the marked areas.');
    }
    return result;
  };
  const save=()=>{
    const fields=panel.querySelector('.wall-fields');
    if(fields?.querySelector('.gap-feedback:not([hidden])')){
      fields.requestSubmit();
      if(fields.querySelector('.gap-feedback:not([hidden])'))return;
    }
    if(check.issues.length)return;
    if(state.commitAddedFrame)return state.commitAddedFrame(list,index);
    state.redo({...(state.marked?{regions:state.draftRegions}:{}),[state.adjusted?'adjusted':'manual']:list,active:index,editing:null,family:list[0].family,selectedByUser:true});
  };
  const undo=state.cancelRepair||state.cancelTurn||state.cancelAdd||(()=>state.redo({editing:null,active:Math.max(0,Math.min(index,base.length-1))}));
  const historyBar=panel.querySelector('.design-history');
  const back=button(state.picker==='grid'?'← Back to grid':'← Back to sizes',()=>state.backFromDraft(),'back-picker');
  back.hidden=true;
  historyBar.prepend(back);
  state.backFromDraft=()=>adding?state.returnToPicker():undo();
  const pending=new EditHistory();
  const syncDraft=()=>{
    state.draftPast=pending.past.length;
    state.draftFuture=pending.future.length;
    state.historyButtons();
  };
  const remember=()=>{
    pending.push(structuredClone({list,index,editing}));
    syncDraft();
  };
  state.travelDraft=forward=>{
    const target=pending.travel(forward,structuredClone({list,index,editing}));
    if(!target)return false;
    list=target.list;index=target.index;selected=-1;edit();syncDraft();return true;
  };
  state.changeDraft=(next,active)=>{
    remember();list=next;index=active;state.active=active;
    edit();panel.scrollTop=0;
  };
  const rotate=()=>{
    panel.scrollTop=0;
    remember();
    const u=list[index];
    list[index]=geometry.exactProduct(catalog,engine,{...u,rotated:!u.rotated},centre(u));
    edit();
  };
  const commit=button('Place here',save,'primary');
  const discard=button('Cancel',undo);
  const rotateBtn=button('Rotate 90°',rotate);
  const targetBar=el('div',null,'draft-target'),targetName=el('strong');
  const remove=button('Delete frame',()=>state.deleteDraftSelection(),'delete-frame');
  targetBar.append(targetName,remove);targetBar.hidden=true;controls.prepend(targetBar);
  state.inspectDraft=i=>{
    if(!editing||!list[i])return;
    selected=i;
    panel.scrollTop=0;
    refresh();
    board.focus?.({preventScroll:true});
  };
  state.deleteDraftSelection=()=>{
    if(!editing||selected<0)return;
    if(selected===index&&adding)return state.returnToPicker();
    const remaining=list.filter((_,i)=>i!==selected);
    if(!remaining.length){
      state.redo({mode:'size',manual:[],regions:[],active:0,editing:null});
      return;
    }
    const active=selected===index?Math.min(index,remaining.length-1):index-Number(selected<index);
    const regions=state.addRegions||frame.regions||[];
    const boxes=regions.filter(b=>remaining.some(u=>geometry.insideMark(u,b)));
    if(state.addRegions){
      const {x,y,w,h}=remaining[active];
      boxes.push({x,y,w,h});
    }
    if(boxes.length){
      const err=state.checkAreas(boxes,remaining).issues[0];
      if(err){message.textContent=err;return;}
      state.redo({mode:'marked',adjusted:remaining,manual:[],regions:boxes,editing:null,active,
        marks:{index:boxes.findIndex(b=>geometry.insideMark(remaining[active],b))},
        selectedByUser:true,billing:boxes.length>1?(settings.addingTo?.settings.billing||state.billing):''});
      return;
    }
    remember();list=remaining;index=active;selected=-1;
    refresh();
    if(!check.issues.length)save();
  };
  function refresh(){
    check=validate();
    const bad=!!check.issues.length;
    showProduct(list);
    const target=selected<0?index:selected,inspecting=target!==index;
    controls.classList.toggle('inspecting',inspecting);
    state.active=index;
    state.editing={units:list,index,inspecting};
    state.syncCommands();
    showGaps(list,target,check,bad&&!inspecting);
    state.paintMarks?.();
    targetBar.hidden=selected<0;
    targetName.textContent='Frame '+(target+1)+' · '+list[target].code;
    if(inspecting){
      actions.replaceChildren(button('Resume placement',()=>{selected=-1;refresh();}));
      message.textContent='Selected frame highlighted on the plan.';
      message.classList.remove('invalid');
      return;
    }
    if(!actions.contains(commit))actions.replaceChildren(rotateBtn,discard,commit);
    commit.disabled=bad;
    message.classList.toggle('invalid',bad);
    const overlap=bad&&list.some((u,i)=>i!==index&&Math.abs(u.x+u.w/2-list[index].x-list[index].w/2)<(u.w+list[index].w)/2&&Math.abs(u.y+u.h/2-list[index].y-list[index].h/2)<(u.h+list[index].h)/2);
    if(state.cancelRepair&&bad){
      const conflicts=[];
      geometry.placementIssues(working,list,params,conflicts);
      if(conflicts.length)highlightFit(board.querySelector('[data-products]'),list,conflicts,conflicts[0].index);
    }
    if(state.cancelRepair&&!bad){
      message.classList.remove('invalid');
      message.textContent='Fits here. Tap Place here to save or drag to adjust.';
      return;
    }
    message.textContent=overlap?'Frames overlap. Tap again to select the one underneath.':bad?check.issues[0]:'Drag to move or tap Place here.'+(check.top!=null?' Top '+measure(check.top)+' · height review required.':'');
  }
  function edit(){
    if(!editing){
      editing=true;controls.hidden=false;
      panel.scrollTop=0;
      for(const node of panel.querySelectorAll('.sheet-summary,.post-notes,.finish-picker,.preview-choices,.review-checks'))node.remove();
      actions.replaceChildren(rotateBtn,discard,commit);
      panel.querySelector('.frame-position').before(controls);
    }
    refresh();
  }
  function move(x,y){
    if(!press)remember();
    list[index]={...list[index],x,y};edit();
  }
  state.focusUnit=i=>{
    index=i;state.active=i;state.syncCommands();
    if(state.marked&&!editing)state.selectMark(state.areaFor(list[i]),false);
    showGaps(list,index,check,!!check.issues.length);
    if(editing)state.editing.index=i;
  };
  function at(p){
    const u=list[index];
    const reach=Math.min(40,6/screenScale(board.getScreenCTM()));
    const mark=frame.regions?.find(r=>hit(r,p));
    const snap=(n,span,length,key,size)=>{
      const pos=Math.round(n);
      const targets=[params.wallGap,length-params.wallGap-span,(length-span)/2];
      if(mark)targets.unshift(mark[key]+(mark[size]-span)/2,mark[key],mark[key]+mark[size]-span);
      for(const line of targets)
        if(Math.abs(pos-line)<reach)return line;
      return pos;
    };
    const box={x:snap(p.x-press.dx,u.w,frame.room.L,'x','w'),y:snap(p.y-press.dy,u.h,frame.room.W,'y','h'),w:u.w,h:u.h};
    const target=snapGuides(state.guides,box,frame.room,7/screenScale(board.getScreenCTM()));
    move(target.x,target.y);
  }
  state.startProduct=(p,id)=>{
    const i=list.findIndex(u=>hit(u,p));
    if(!editing&&i<0)return false;
    const release=holdPanel(panel);
    if(!editing){state.selectTarget(true,true);state.focusUnit(i);}
    if(state.cancelRepair&&i>=0&&!hit(list[index],p))index=i;
    const u=list[index],inside=hit(u,p);
    press={id,p,inside,release,prior:editing?u:null,dx:inside?p.x-u.x:u.w/2,dy:inside?p.y-u.y:u.h/2};
    state.productPress=press;
    press.before=structuredClone({list,index,editing});
    if(editing)press.target=frameAtTap(list,p,selected<0?index:selected);
    if(!inside&&press.target<0){selected=-1;at(p);}
    return true;
  };
  state.moveProduct=(p,finish)=>{
    if(!press)return;
    const moved=Math.hypot(p.x-press.p.x,p.y-press.p.y)*screenScale(board.getScreenCTM())>=3;
    if(press.target>=0&&!moved&&!press.moved){
      if(finish){
        const i=press.target;press.release();state.productPress=press=null;
        if(state.cancelRepair&&i!==index){index=i;selected=-1;refresh();}
        else state.inspectDraft(i);
      }
      return;
    }
    if(moved||!press.inside||press.moved){
      selected=-1;
      press.moved=true;at(p);
    }
    if(!finish)return;
    press.release();
    if(editing&&(commit.disabled||state.cancelRepair)&&JSON.stringify(press.before.list)!==JSON.stringify(list)){
      pending.push(press.before);syncDraft();
    }
    state.productPress=press=null;
    if(editing&&!commit.disabled&&!state.cancelRepair)save();
  };
  state.cancelProduct=()=>{
    if(!press)return;
    press.release();
    const {prior}=press;state.productPress=press=null;
    if(prior){list[index]=prior;refresh();}
    else if(editing)undo();
  };
  state.rotateFrame=()=>{if(list[index]&&!state.editing?.inspecting&&!state.resizingArea&&(editing||state.units))rotate();};
  if(settings.turning){rotate();return;}
  if(settings.editing){
    list=settings.editing.units.map(rebuild);
    index=settings.editing.index;
    edit();return;
  }
  if(!base.length||settings.add){
    if(base.length)showProduct(base);
    controls.hidden=true;
    state.returnToPicker=()=>{
      list=base.slice();index=Math.max(0,Math.min(index,base.length-1));selected=-1;
      editing=adding=false;state.editing=null;state.active=index;
      pending.clear();syncDraft();back.hidden=true;controls.hidden=true;
      actions.replaceChildren();targetBar.hidden=true;
      state.clearReadings();showProduct(base);state.syncCommands();
      panel.append(picker);state.orientManual?.();
      panel.scrollTop=scrollTop;picker.querySelector('.size-results').scrollTop=choiceTop;
    };
    picker=sizePicker({...ctx,colours:state.colours,family:base[0]?.family,close:base.length?undo:null,onPick:spec=>{
      const u=geometry.exactProduct(catalog,engine,spec,{x:frame.room.L/2,y:frame.room.W/2});
      index=list.length;list.push(u);
      adding=true;back.hidden=false;
      scrollTop=panel.scrollTop;choiceTop=picker.querySelector('.size-results').scrollTop;
      picker.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.size===spec.code)));
      picker.remove();controls.hidden=false;
      list[index]=findProductSpace(frame,params,base,u,candidate=>{
        list[index]=candidate;
        return !validate().issues.length;
      })||u;
      edit();panel.scrollTop=0;
    }});
    return;
  }
  check=validate();
  if(check.issues.length){
    edit();return;
  }
  if(state.adjusted)state.adjusted=base;else state.manual=base;
  state.active=index;
  message.textContent='Tap a frame to edit or drag to move.';
  if(!state.adjusted)actions.append(button('+ Add frame',()=>state.beginAdd(state.picker)));
  if(state.adjusted)controls.hidden=true;
  return {designCode:list[0].family,units:list,...check};
}

// Work on a private copy until Apply. The same checks as manual placement
// run on every preview, including when translating several portions together.
function openAlignment(ctx,shown){
  const {state,geometry,frame,board,panel,measure,showProduct,minimum,slab,params,catalog,underBeams,parse,paintAreas}=ctx;
  if(state.alignment||!shown)return;
  const original=shown.units,active=shown.index;
  const working={...frame,previewSlabs:true,underBeams,underDucts:true};
  const drop=catalog.designs.find(d=>d.code===original[0].family).installationDrop;
  let units=original,index=active,refs,selected=-1,check,drag;
  const boxNow=()=>geometry.alignmentBox(units,index);
  const body=el('section',null,'centre-editor');
  const lineRow=cls=>{const row=el('div',null,cls);body.append(row);return row;};
  const title=lineRow('centre-title');
  const scope=el('select');scope.setAttribute('aria-label','Centre which portions');
  original.forEach((u,i)=>scope.add(new Option('Portion '+(i+1)+' · '+u.code,i)));
  if(original.length>1)scope.add(new Option('All together','all'));
  scope.value=String(index);
  title.append(el('strong','Centre & gaps'),original.length>1?scope:el('span',original[0].code));
  const sources=lineRow('centre-sources');
  const hint=el('p','Drag a + or tap it, then tap a wall, beam or duct.');body.append(hint);
  const grid=lineRow('centre-points');
  const form=el('form',null,'centre-distance');
  const input=el('input');input.inputMode='decimal';input.placeholder='Exact gap';
  const sideName=el('label');input.id='edgeDistance';sideName.htmlFor=input.id;
  form.append(sideName,input,el('button','Set'));body.append(form);
  const actions=lineRow('centre-axis');
  for(const [label,mode,icon] of [['Horizontal','x','↔'],['Vertical','y','↕'],['Both','both','✥']]){
    const b=button('',()=>align(mode==='both'||board.viewPose.rotation%180===0?mode:mode==='x'?'y':'x'));b.dataset.axis=mode;
    b.append(el('span',icon),el('strong',label));actions.append(b);
  }
  const runs=frame.obstacles.filter(o=>['Beam','Duct'].includes(o.kind)&&o.edges?.length===4&&
    !o.edges.some(e=>e.rise)&&Number.isFinite(o.topLimit));
  const allow=el('input');allow.type='checkbox';allow.checked=underBeams;
  const openings=(frame.openings||[]).filter(o=>o.length>0);
  if(runs.length||openings.length){
    const row=lineRow('centre-under'),target=el('select');
    const prompt=openings.length?'Align centre with':'Centre directly under';
    target.setAttribute('aria-label',prompt);
    target.add(new Option(prompt+'…',''));
    const targets=[];
    function addTarget(label,move){
      target.add(new Option(label,String(targets.length)));
      targets.push(move);
    }
    for(const run of runs){
      const name=frame.obstacleLabels[frame.obstacles.indexOf(run)];
      addTarget((openings.length?'Under ':'')+name,()=>geometry.alignUnder(units,index,run));
    }
    for(const o of openings)addTarget('Facing '+o.name,()=>geometry.alignWithOpening(units,index,o));
    target.onchange=()=>{
      if(target.value==='')return;
      const move=targets[Number(target.value)];
      target.value='';
      units=move();
      selected=-1;use('nearest');
    };
    row.append(target);
    if(runs.some(r=>r.kind==='Beam')){
      const label=el('label');label.append(allow,'Allow below beams');row.append(label);
      allow.onchange=()=>{working.underBeams=allow.checked;refresh(false);};
    }
  }
  const status=el('p');status.setAttribute('role','status');body.append(status);
  const footer=lineRow('centre-actions');
  const apply=button('Apply',()=>{
    if(selected>=0&&input.value.trim())form.requestSubmit();
    if(check.issues.length||apply.disabled)return;
    state.redo({...(state.marked?{regions:state.draftRegions}:{}),[state.mode==='size'?'manual':'adjusted']:units,active:index??active,editing:null,family:units[0].family},working.underBeams);
  },'primary');
  footer.append(button('Reset',()=>{units=original;selected=-1;allow.checked=working.underBeams=underBeams;use('walls');}),button('Cancel',close),apply);
  panel.prepend(body);
  board.style.cursor='';
  function close(){
    cancel();body.remove();state.alignment=null;state.alignPress=null;
    board.querySelector('[data-centre-points]')?.remove();
    state.draftRegions=null;showProduct(original);state.repaint();paintAreas();
  }
  function use(source){
    try{refs=geometry.alignmentReferences(frame,units,index,source);}
    catch(err){status.textContent=err.message;return;}
    for(const btn of sources.children)btn.setAttribute('aria-pressed',String(btn.dataset.source===source));
    refresh();
  }
  function source(label,key){
    const b=button(label,()=>{selected=-1;use(key);});b.dataset.source=key;sources.append(b);
  }
  source('Room walls','walls');source('Nearest','nearest');
  if(frame.regions?.length)source('Marked area','mark');
  scope.onchange=()=>{
    index=scope.value==='all'?null:Number(scope.value);
    selected=-1;use('walls');
  };
  function align(mode,value){
    try{units=geometry.alignProducts(units,index,refs,mode,value);refresh();}
    catch(err){status.textContent=err.message;status.className='error';apply.disabled=true;}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    let mm;
    try{mm=parse(input);}catch{}
    align(selected,mm);
  };
  function choose(i){
    selected=selected===i?-1:i;refresh(false);
  }
  const names=sideNames.map(name=>viewSide(name,board.viewPose));
  const buttons=names.map((name,i)=>{
    const b=button('',()=>choose(i));b.dataset.edge=name;b.style.order=sideNames.indexOf(name);grid.append(b);return b;
  });
  function refresh(product=true){
    const b=boxNow(),readings=geometry.alignmentGaps(b,refs);
    const marks=refs.some(ref=>ref?.kind==='mark')?{regions:frame.regions}:translatedMarks(frame,original,units);
    check=geometry.checkExact({...working,regions:marks.regions},units,params,slab,drop,minimum);
    if(marks.error)check.issues.unshift(marks.error);
    if(state.marked){state.draftRegions=marks.regions;paintAreas();}
    if(product)showProduct(units);
    for(const [i,g] of readings.entries()){
      const btn=buttons[i];
      btn.setAttribute('aria-pressed',String(selected===i));
      const value=g.mm==null?'Pick':g.mm<0?'Past edge':measure(g.mm);
      btn.replaceChildren(el('small',names[i]),el('strong',value),el('small',g.end?.label||'Choose +'));
    }
    form.hidden=selected<0;
    if(selected>=0){
      sideName.textContent=names[selected]+' gap';
      input.value='';input.placeholder=readings[selected].mm>=0?measure(readings[selected].mm):'Exact gap';
      input.setAttribute('aria-label',names[selected]+' gap');
    }
    hint.textContent=selected<0?'Drag a + or tap it, then tap a wall, beam or duct.':
      names[selected]+' + selected. Tap a new edge or enter a gap.';
    const crossed=check.crossings.map(c=>c.name+' · '+measure(c.limit+c.clearance-check.top)+' clear below');
    const issue=check.issues[0];
    status.textContent=issue?(/check Beam/.test(issue)&&!working.underBeams&&runs.some(o=>o.kind==='Beam')?
      'Beam in the way. Check “Allow below beams” to test the height, or move clear.':issue):
      crossed.length?crossed.join(' · ')+' · Height review required':'Outer frame to reference points';
    status.className=check.issues.length?'error':'';
    apply.disabled=!!check.issues.length;
    paint();
  }
  function paint(){
    board.querySelector('[data-layout-gaps]')?.remove();
    board.querySelector('[data-centre-points]')?.remove();
    const b=boxNow(),readings=geometry.alignmentGaps(b,refs);
    paintDimensions(board,frame,b,readings.filter(g=>g.mm>=0),!!check.issues.length,measure,
      side=>editProductGap(ctx,working,units,index,refs,side,next=>{
        units=next;selected=-1;refresh();
      },true));
    const scale=screenScale(board.getScreenCTM());
    const root=add(board,'g',{'data-centre-points':'','pointer-events':'none'});
    for(const [i,r] of refs.entries()){
      if(!r)continue;
      const p=frame.world(r),a=frame.world(readings[i].start);
      const q=frame.world({x:Math.min(Math.max(readings[i].start.x,b.x),b.x+b.w),y:Math.min(Math.max(readings[i].start.y,b.y),b.y+b.h)});
      line(root,{d:'M'+q.x+' '+q.y+'L'+a.x+' '+a.y,stroke:'#42786c','stroke-dasharray':'2 4'});
      const g=add(root,'g',{'data-centre-plus':names[i],transform:'translate('+p.x+' '+p.y+') scale('+1/scale+')'});
      add(g,'circle',{'pointer-events':'all',r:12,fill:i===selected?'#ffd23f':'#075c50',stroke:'white','stroke-width':2});
      add(g,'path',{d:'M-5 0H5M0 -5V5',fill:'none',stroke:i===selected?'#242314':'white','stroke-width':2.4,'stroke-linecap':'round'});
    }
  }
  function start(p,e){
    const scale=screenScale(board.getScreenCTM());
    let closest=-1,best=e.pointerType==='touch'?24:15;
    refs.forEach((r,i)=>{
      if(!r)return;
      const dist=Math.hypot(r.x-p.x,r.y-p.y)*scale;
      if(dist<best){closest=i;best=dist;}
    });
    if(closest<0&&selected<0)return false;
    const side=closest>=0?closest:selected;
    drag={id:e.pointerId,side,p,release:holdPanel(panel),prior:refs[side],selected,closest};
    state.alignPress=drag;
    return true;
  }
  function move(p,finish){
    if(!drag)return;
    const scale=screenScale(board.getScreenCTM());
    if(!finish&&Math.hypot(p.x-drag.p.x,p.y-drag.p.y)*scale<3&&!drag.moved)return;
    if(finish&&!drag.moved&&drag.closest>=0&&Math.hypot(p.x-drag.p.x,p.y-drag.p.y)*scale<5){
      const i=drag.side;drag.release();drag=state.alignPress=null;choose(i);return;
    }
    drag.moved=true;selected=drag.side;
    refs[selected]=geometry.pickAlignmentPoint(frame,units,index,p,12/scale);
    if(finish){
      drag.release();drag=state.alignPress=null;
      for(const b of sources.children)b.setAttribute('aria-pressed','false');
    }
    refresh(false);
  }
  function cancel(){
    if(!drag)return;
    refs[drag.side]=drag.prior;selected=drag.selected;
    drag.release();drag=state.alignPress=null;refresh(false);
  }
  function orient(){
    const value=input.value;
    buttons.forEach((b,i)=>{
      names[i]=viewSide(sideNames[i],board.viewPose);
      b.dataset.edge=names[i];b.style.order=sideNames.indexOf(names[i]);
    });
    refresh(false);
    input.value=value;
  }
  state.alignment={start,move,cancel,paint,close,orient};
  paintAreas();use('walls');
}

const sideNames=['Left','Right','Top','Bottom'];

// The drawing labels and the four wall fields must enforce the same limits.
function checkedGap(ctx,working,units,index,refs,edge,mm,checkWall=true){
  const {geometry,catalog,params,slab,minimum,measure}=ctx;
  const drop=catalog.designs.find(d=>d.code===units[0].family).installationDrop;
  const next=geometry.alignProducts(units,index,refs,edge,mm);
  const marks=refs[edge]?.kind==='mark'?{regions:working.regions}:translatedMarks(working,ctx.state.units||units,next);
  if(marks.error)throw Error(marks.error);
  const check=geometry.checkExact({...working,regions:marks.regions},next,params,slab,drop,minimum);
  if(check.issues.length){
    if(check.issues.some(s=>s.includes('marked area'))){
      const from=geometry.alignmentBox(units,index);
      const limit=geometry.markedGapRange(working,from,geometry.alignmentGaps(from,refs)[edge]);
      if(limit)throw Error('This mark allows '+measure(limit.min)+' to '+measure(limit.max)+'. Resize or move the mark for more room.');
    }
    throw Error(check.issues[0]);
  }
  if(checkWall&&refs[edge]?.kind==='wall'&&index!=null){
    const actual=geometry.alignmentReferences(working,next,index,'walls');
    if(actual[edge]?.label!==refs[edge].label||Math.abs(geometry.alignmentGaps(next[index],actual)[edge].mm-mm)>1e-5)
      throw Error('That gap crosses a corner. Check the new reference wall.');
  }
  return next;
}

function wallInputs(ctx,form,working,units,index,walls,refs,editable,commit){
  const {geometry,board,measureUnit,measure}=ctx;
  const display=(input,gap)=>{
    if(gap.end)ctx.put(input,gap.mm,3);
    else input.value='—';
  };
  const feedback=el('div',null,'gap-feedback'),status=el('span'),apply=el('button','Update','primary');
  const slots=el('div',null,'wall-slots');
  form.replaceChildren(slots,feedback);
  status.setAttribute('role','status');
  feedback.append(status,button('Cancel',()=>reset()),apply);
  feedback.hidden=true;
  // Stage consecutive edits (e.g. left then top) as one undoable move.
  // Always start from the exact coordinates, never the rounded display.
  let active=-1,base=units,candidate=units,targets=refs;
  const inputs=walls.map((g,i)=>{
    const label=el('label'),side=viewSide(g.side,board.viewPose);
    label.style.order=viewOrder(g.side,board.viewPose);
    const input=el('input');
    input.type='text';input.autocomplete='off';input.inputMode=measureUnit==='ft-in'?'text':'decimal';
    input.dataset.side=side;
    const name=side+(g.wall!=null?' · W'+(g.wall+1):'');
    label.append(el('span',name),input);
    input.setAttribute('aria-label',name+' ('+(input.dataset.entryUnit||ctx.unit)+')');
    display(input,g);
    input.readOnly=!editable||!g.end;
    slots.append(label);
    if(!input.readOnly){
      input.onfocus=()=>input.select();
      input.oninput=()=>{
        if(active!==i){
          base=candidate;
          targets=geometry.alignmentReferences(working,base,index,'walls');
          active=i;
        }
        preview();
      };
    }
    return input;
  });
  const original=inputs.map(input=>input.value);
  slots.classList.toggle('long-values',original.some(v=>v.length>7));
  function reset(){
    active=-1;base=candidate=units;targets=refs;
    ctx.state.gapPreview=null;
    ctx.state.paintMarks?.();ctx.state.repaint();
    feedback.hidden=true;
    refreshFields(refs);
  }
  function refreshFields(points){
    geometry.alignmentGaps(candidate[index],points).forEach((gap,i)=>{
      const input=inputs[i];
      input.removeAttribute('aria-invalid');
      if(i===active)return;
      display(input,gap);
      const name=input.dataset.side+(gap.end?' · '+gap.end.label:'');
      input.previousElementSibling.textContent=name;
      input.setAttribute('aria-label',name+' ('+(input.dataset.entryUnit||ctx.unit)+')');
    });
  }
  function outline(){
    ctx.state.gapPreview=candidate===units?null:{units:candidate,index,regions:translatedMarks(working,units,candidate).regions};
    ctx.state.paintMarks?.();
    ctx.state.repaint();
  }
  function preview(){
    if(active<0)return;
    const input=inputs[active];
    feedback.hidden=false;
    try{
      const mm=ctx.parse(input);
      if(!Number.isFinite(mm))throw Error('Enter a length, for example 150 mm or 5 ft 6 in.');
      const next=checkedGap(ctx,working,base,index,targets,active,mm);
      if(Math.abs(next[index].x-units[index].x)<1e-6&&Math.abs(next[index].y-units[index].y)<1e-6){
        reset();return;
      }
      candidate=next;
      const actual=geometry.alignmentReferences(working,next,index,'walls');
      refreshFields(actual);outline();
      const other=active^1;
      const gap=geometry.alignmentGaps(next[index],actual)[other];
      status.textContent=gap.end?viewSide(gap.side,board.viewPose)+' · '+measure(gap.mm):measure(mm);
      input.removeAttribute('aria-invalid');apply.disabled=false;
      return next;
    }catch(err){
      candidate=base;refreshFields(targets);outline();
      input.setAttribute('aria-invalid','true');
      status.textContent=err.message;apply.disabled=true;
    }
  }
  form.onkeydown=e=>{
    if(e.key==='Escape'){
      e.stopPropagation();e.preventDefault();reset();e.target.blur();
    }
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const next=preview();
    if(next)commit(next,index);
  };
}

// The label and the inspector share this edit. Keep the picked reference
// fixed and only commit a translation after checking the entire layout.
function editProductGap(ctx,working,units,index,refs,side,commit,inCentre=false){
  const {geometry,measure,params}=ctx;
  const box=geometry.alignmentBox(units,index);
  const reading=geometry.alignmentGaps(box,refs)[side];
  if(!reading.end||document.querySelector('dialog[open]'))return;
  const dialog=el('dialog',null,'product-gap');
  dialog.setAttribute('aria-labelledby','gapTitle');
  const orientation=ctx.board.viewPose;
  const form=el('form'),title=el('h2','Edit '+viewSide(reading.side,orientation).toLowerCase()+' gap');
  title.id='gapTitle';
  const name=index===null?'All portions':units[index].code+(units.length>1?' · Portion '+(index+1):'');
  const ref=reading.end.kind==='mark'?'marked edge':reading.end.label;
  const label=el('label',name+' to '+ref);
  const row=el('div',null,'gap-entry'),input=el('input'),select=el('select');
  input.type='text';input.autocomplete='off';input.id='productGap';input.dataset.reference=reading.end.kind;label.htmlFor=input.id;
  select.setAttribute('aria-label','Gap unit');
  for(const unit in lengthUnits)select.add(new Option(unit==='ft-in'?'ft + in':unit,unit));
  let unit=select.value=ctx.measureUnit,prefill,exact;
  function fill(mm){
    input.inputMode=unit==='ft-in'?'text':'decimal';
    exact=mm;
    prefill=input.value=mm==null?'':unit==='ft-in'?formatLength(mm,unit):String(Number((mm/lengthUnits[unit]).toFixed(6)));
  }
  fill(reading.mm>=0?reading.mm:null);
  const read=()=>input.value===prefill&&exact!=null?exact:parseLength(input.value,unit);
  const message=el('p');message.setAttribute('role','status');
  const save=el('button',inCentre?'Preview':'Update','primary');save.type='submit';
  const actions=el('div',null,'gap-actions');
  actions.append(button('Cancel',()=>dialog.close()),save);
  row.append(input,select);
  form.append(title,label,row,message,actions);dialog.append(form);
  const neighbour=reading.end.portion;
  let moving=index,edge=side,targets=refs;
  if(neighbour!=null&&!inCentre&&!ctx.state.editing){
    title.textContent='Gap between SUNROOOFs';
    label.textContent='Edge to edge';
    const pick=el('div',null,'gap-moving');
    pick.setAttribute('role','group');pick.setAttribute('aria-label','Choose which SUNROOOF to move');
    const reverse=geometry.alignmentReferences(working,units,neighbour);
    reverse[side^1]={...reading.start,kind:'object',label:'Portion '+(index+1),portion:index};
    const ids=side%2?[index,neighbour]:[neighbour,index];
    ids.forEach((id,i)=>{
      const part=viewSide(sideNames[(side<2?0:2)+i],orientation);
      const btn=button(part+' · '+(id+1),()=>{
        moving=id;edge=id===index?side:side^1;targets=id===index?refs:reverse;
        for(const b of pick.children)b.setAttribute('aria-pressed',String(b===btn));
        preview();input.focus();input.select();
      });
      btn.style.order=sideNames.indexOf(part);btn.setAttribute('aria-pressed',String(id===index));
      pick.append(btn);
    });
    label.before(el('span','Which SUNROOOF should move?'),pick);
  }
  function preview(){
    try{
      const mm=read();
      if(neighbour!=null&&mm<params.portionGap-1e-6)
        throw Error('Keep at least '+measure(params.portionGap)+' between SUNROOOFs.');
      const next=checkedGap(ctx,working,units,moving,targets,edge,mm,!inCentre);
      const delta=mm-reading.mm;
      const opposite=edge^1;
      const other=geometry.alignmentGaps(geometry.alignmentBox(next,moving),targets)[opposite];
      const movement=Math.abs(delta)<1e-6?'Current gap '+measure(mm):
        'Move '+measure(Math.abs(delta))+' '+['left','right','up','down'][viewOrder(sideNames[delta>0?opposite:edge],orientation)];
      message.textContent=movement+(other.mm>=0?' · '+viewSide(other.side,orientation)+' gap '+measure(other.mm):'');
      message.className='';save.disabled=false;
      return next;
    }catch(err){
      message.textContent=err.message;message.className='error';save.disabled=true;
    }
  }
  input.oninput=preview;
  select.onchange=()=>{
    let mm;
    try{mm=read();}catch{/* Keep incomplete text until the user finishes. */}
    unit=select.value;
    if(mm!=null)fill(mm);
    else{prefill=null;input.inputMode=unit==='ft-in'?'text':'decimal';}
    preview();input.focus();input.select();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const next=preview();
    if(!next)return;
    dialog.close();
    if(Math.abs(read()-reading.mm)>1e-6)commit(next,moving,targets[edge]?.kind!=='mark');
  };
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);preview();dialog.showModal();input.focus();input.select();
}

// The same installation covers and Best / alternatives interaction as pre-design.
// Preserve solver ranking within each family, independent of the display order.
export function markedDesigns({panel,frame,catalog,scenePath,select,expanded}){
  const root=el('section',null,'marked-designs');
  root.setAttribute('aria-label','SUNROOOF designs');
  const cards=el('div',null,'design-covers'),options=el('div',null,'design-fits');
  const status=el('small','Finding layouts…');
  status.setAttribute('role','status');
  root.append(cards,options,status);
  panel.querySelector('.design-history').after(root);
  const covers={GR:'GR-cover.webp',CL:'CL-TK-2.jpg',MI:'MI-BZ-1.jpg'};
  const items=new Map();
  let current,chosen,results;
  function paint(){
    options.replaceChildren();
    status.hidden=!!results;
    for(const [code,{cover,more,name}] of items){
      const fits=results?.filter(o=>o.designCode===code).slice(0,3)||[];
      const open=expanded===code;
      cover.setAttribute('aria-pressed',String(current===code));
      more.setAttribute('aria-expanded',String(open));
      more.setAttribute('aria-label',(open?'Hide ':'Show ')+name+' layouts');
      more.textContent=open?'−':'+';
      cover.disabled=more.disabled=!results;
      if(!open)continue;
      if(!fits.length){
        status.hidden=false;
        status.textContent='No '+name+' layout fits. Resize the marked area or check clearances.';
      }
      fits.forEach((fit,i)=>{
        const b=button('',()=>select(fit,code));
        const codes=new Map();
        for(const u of fit.units)codes.set(u.code,(codes.get(u.code)||0)+1);
        const label=[...codes].map(([key,count])=>(count>1?count+' × ':'')+key).join(' + ');
        b.setAttribute('aria-pressed',String(chosen===fit));
        b.append(el('strong',i?'Option '+(i+1):'Best'),layoutMap(frame,fit.units,scenePath),el('small',label));
        options.append(b);
      });
    }
  }
  for(const [code,file] of Object.entries(covers)){
    const name=catalog.designs.find(d=>d.code===code)?.name||code;
    const card=el('div'),image=el('img');
    image.alt='';image.src='brand/gallery/'+file;
    const choose=toggle=>{
      const fit=results.find(o=>o.designCode===code);
      expanded=(!fit||toggle&&expanded!==code)?code:null;
      if(fit&&(!toggle||current!==code)&&fit!==chosen)select(fit,expanded);
      paint();
    };
    const cover=button('',()=>choose(false),'design-photo');
    cover.dataset.family=code;
    cover.append(image,el('strong',name));
    const more=button('+',()=>choose(true),'design-expand');
    more.dataset.expand=code;
    card.append(cover,more);cards.append(card);
    items.set(code,{cover,more,name});
  }
  paint();
  return {
    show(list,code,selected){results=list;current=code;chosen=selected;paint();},
    error(){status.hidden=false;status.textContent='Could not load layouts. Try again.';}
  };
}
