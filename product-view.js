import {screenScale,labelTransform,viewSide,viewOrder} from './plan-view.js';
import {parseLength,formatLength,units as lengthUnits} from './model.js';
import {EditHistory} from './edit-history.js';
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
const title=d=>d.code==='GR'?'Modern':d.name;
const hit=(u,p)=>p.x>=u.x&&p.x<=u.x+u.w&&p.y>=u.y&&p.y<=u.y+u.h;

// Keep dimensions in the measured wall frame, including when the room
// itself is drawn at an angle. Short gaps stay readable in the four cells.
function paintDimensions(board,frame,u,readings,invalid,measure,edit){
  board.querySelector('[data-layout-gaps]')?.remove();
  const p=frame.world({x:0,y:0}),scale=screenScale(board.getScreenCTM());
  if(!scale)return;
  const colour=invalid?'#b13625':'#006b60';
  const group=add(board,'g',{'data-layout-gaps':'','pointer-events':'none',transform:'translate('+p.x+' '+p.y+') rotate('+frame.angle+')'});
  add(group,'rect',{...box(u),fill:invalid?'#ff44222b':'none',stroke:colour,'stroke-width':2,'vector-effect':'non-scaling-stroke'});
  for(const g of readings.walls){
    if(!g.end)continue;
    const a=g.start,b=g.end;
    const span=scale*g.mm,vertical=g.side==='Top'||g.side==='Bottom';
    line(group,{d:'M'+a.x+' '+a.y+'L'+b.x+' '+b.y,stroke:colour,'stroke-dasharray':'4 3','stroke-width':1.25});
    for(const q of [a,b])add(group,'circle',{cx:q.x,cy:q.y,r:2.6/scale,fill:colour});
    const label=measure(g.mm);
    // A horizontal label fits short top and bottom runs without covering
    // the frame or the wall. Narrower gaps stay in the readings panel.
    const short=span<(vertical?48:16)+label.length*6.5;
    const portion=g.end.portion!=null;
    if(!portion&&short&&(!vertical||span<27))continue;
    const width=label.length*6.6+12;
    let cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
    const turn=vertical&&!short;
    // A resize grip must stay visible and tappable even on a very small phone.
    const mark=frame.regions?.find(r=>u.x>=r.x-1e-6&&u.y>=r.y-1e-6&&u.x+u.w<=r.x+r.w+1e-6&&u.y+u.h<=r.y+r.h+1e-6);
    if(mark&&board.querySelector('[data-mark-grip]')){
      const xs=[mark.x,mark.x+mark.w/2,mark.x+mark.w],ys=[mark.y,mark.y+mark.h/2,mark.y+mark.h];
      const overlaps=(x0,y0)=>xs.some((x,i)=>ys.some((y,j)=>(i!==1||j!==1)&&
        Math.abs(x-x0)*scale<(turn?17:width/2)+9&&Math.abs(y-y0)*scale<(turn?width/2:17)+9));
      if(overlaps(cx,cy)){
        if(!portion)continue;
        const shift=(vertical?width/2+14:30)/scale;
        const to=[-shift,shift].map(t=>vertical?{x:cx+t,y:cy}:{x:cx,y:cy+t}).find(p=>!overlaps(p.x,p.y));
        if(!to)continue;
        line(group,{d:'M'+cx+' '+cy+'L'+to.x+' '+to.y,stroke:colour,'stroke-width':1});
        cx=to.x;cy=to.y;
      }
    }
    const mid=add(group,'g',{transform:'translate('+cx+' '+cy+') '+labelTransform(turn?-90:0,board.viewPose,frame.angle)+' scale('+(1/scale)+')'});
    if(edit){
      const side=sideNames.indexOf(g.side);
      mid.setAttribute('data-edit-product-gap',g.side);
      if(portion)mid.setAttribute('data-to-portion',g.end.portion+1);
      mid.setAttribute('tabindex','0');
      mid.setAttribute('role','button');
      mid.setAttribute('aria-label','Edit '+viewSide(g.side,board.viewPose)+' gap to '+g.end.label+', '+label);
      const pad=vertical&&!turn?Math.min(17,Math.max(10,span/2-14)):17;
      add(mid,'rect',{x:-width/2,y:-pad,width,height:2*pad,fill:'transparent','pointer-events':'all'});
      mid.addEventListener('editgap',()=>edit(side));
      mid.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();edit(side);}
      };
    }
    add(mid,'rect',{x:-width/2,y:-10,width,height:20,rx:5,fill:'white',stroke:'#b5d6cb'});
    add(mid,'text',{'text-anchor':'middle',y:4,'font-weight':650,'font-size':11,fill:colour}).textContent=label;
  }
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
  const header=el('div',null,'portion-head'),cells=el('div',null,'layout-cells');
  const details=el('details'),clear=el('summary'),list=el('div',null,'layout-distances');
  const edgeRow=el('div',null,'near-edges');
  details.append(clear,list);root.append(header,cells,edgeRow,details);
  panel.append(root);root.hidden=true;
  let shown;
  const editable=state.mode!=='approved';
  function edit(side,refs=shown.refs){
    const {units,index}=shown;
    const working={...frame,previewSlabs:true,underBeams:ctx.underBeams,underDucts:true};
    editProductGap(ctx,working,units,index,refs,side,(next,active)=>{
      state.redo({[state.mode==='size'?'manual':'adjusted']:next,active,editing:null,family:next[0].family});
    });
  }
  const launch=button('Centre & gaps',()=>openAlignment(ctx,shown),'open-centre');
  if(state.mode!=='approved')root.append(launch);
  let orientation=board.viewPose;
  state.repaint=()=>{
    if(orientation!==board.viewPose){
      orientation=board.viewPose;
      state.orientManual?.();
      state.alignment?.orient();
      if(shown)return showReadings(shown.units,shown.index,shown.level,shown.invalid);
    }
    if(state.alignment){state.alignment.paint();return;}
    if(state.deselected&&!state.editing){
      board.querySelector('[data-layout-gaps]')?.remove();
      return;
    }
    if(shown)paintDimensions(board,frame,shown.u,shown.data,shown.invalid,measure,editable&&!state.picking?edit:null);
  };
  return showReadings;
  function showReadings(units,index,level,invalid=false){
    orientation=board.viewPose;
    root.hidden=false;
    const u=units[index],data=geometry.productGaps({...frame,underDucts:true,underBeams:true,top:level.top},units,index);
    const objectRefs=new Map();
    const refs=geometry.alignmentReferences(frame,units,index,'nearest',objectRefs);
    const guides=geometry.alignmentGaps(u,refs);
    shown={units,index,u,refs,level,data:{...data,walls:guides},invalid};state.repaint();
    edgeRow.replaceChildren();
    for(const [i,g] of guides.entries()){
      if(g.end?.kind!=='object')continue;
      const text=g.end.portion!=null?'Gap '+(index+1)+' ↔ '+(g.end.portion+1)+' · '+measure(g.mm):
        viewSide(g.side,orientation)+' · '+g.end.label+' · '+measure(g.mm);
      const item=state.mode==='approved'?el('span',text):button(text+'  ›',()=>edit(i));
      edgeRow.append(item);
    }
    const heading=el('strong',u.code+' · '+measure(u.w)+' × '+measure(u.h));
    header.replaceChildren(heading);
    if(units.length>1){
      const select=el('select');select.setAttribute('aria-label','Show gaps for portion');
      units.forEach((v,i)=>select.add(new Option('Portion '+(i+1)+' · '+v.code,String(i))));
      select.disabled=!!state.editing;select.value=String(index);select.onchange=()=>{state.selectTarget();state.focusUnit(Number(select.value));};header.append(select);
    }
    cells.replaceChildren();
    const wallRefs=geometry.alignmentReferences(frame,units,index,'walls');
    const markRefs=data.margins?geometry.alignmentReferences(frame,units,index,'mark'):null;
    for(const [i,g] of data.walls.entries()){
      const cell=el('div');
      const wall=editable&&g.end?button('',()=>edit(i,wallRefs),'gap-value'):el('span');
      cell.style.order=viewOrder(g.side,orientation);
      wall.append(el('small',viewSide(g.side,orientation)+(g.wall!=null?' · W'+(g.wall+1):'')),el('strong',g.end?measure(g.mm):'Outside'));
      cell.append(wall);
      if(markRefs){
        const text='Mark '+measure(data.margins[i]);
        const mark=editable?button(text,()=>edit(i,markRefs),'gap-mark'):el('small',text);
        mark.setAttribute('aria-label',viewSide(g.side,orientation)+' '+text);
        cell.append(mark);
      }
      cells.append(cell);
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

export function sizePicker({panel,geometry,catalog,engine,colours,measure,family,onPick,close}){
  const section=el('section',null,'size-picker'),input=el('input');
  input.type='search';input.placeholder='Search 4 × 3, Minimalist or MI4C';
  input.setAttribute('aria-label','Search panel size or design');
  const head=el('div',null,'size-actions');head.append(input);
  if(close)head.append(button('Cancel',close));
  const chips=el('div',null,'size-actions');
  for(const text of ['4 × 3','4 × 2','3 × 2','2 × 2'])chips.append(button(text,()=>{input.value=text;update();}));
  const choices=el('div',null,'size-results');
  const update=()=>{
    choices.replaceChildren();
    const matches=geometry.searchSizes(catalog,input.value).filter(m=>!family||m.family===family);
    if(!input.value.trim()){
      const featured=m=>m.size.cols===4&&m.size.rows===3;
      matches.sort((a,b)=>Number(featured(b))-Number(featured(a)));
    }
    if(!matches.length)choices.append(el('p','No matching catalogue size. Try 4 × 3 or a product code.'));
    for(const {family:code,size} of matches){
      const design=catalog.designs.find(d=>d.code===code);
      const finish=colours[code]||design.colours[0].code;
      const {colsSide,rowsSide}=engine.outerOf(size,finish);
      const b=button('',()=>onPick({family:code,code:size.code,finish,rotated:false}));
      b.dataset.size=size.code;
      const grid=el('span',null,'size-grid');grid.style.gridTemplateColumns='repeat('+size.cols+',1fr)';
      for(let i=0;i<size.consoles;i++)grid.append(el('i'));
      const description=el('span');
      description.append(el('strong',title(design)+' · '+size.cols+' × '+size.rows),el('small',size.code+' · '+measure(colsSide)+' × '+measure(rowsSide)));
      b.append(grid,description,el('span','›'));choices.append(b);
    }
    choices.scrollTop=0;
  };
  input.oninput=update;
  input.onkeydown=e=>{if(e.key==='Enter'&&choices.childElementCount===1)choices.querySelector('button')?.click();};
  section.append(head,chips,choices,el('small','Choose a panel grid. Dimensions include the outer frame.'));
  panel.append(section);update();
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

export function manualEditor(ctx){
  const {state,panel,frame,catalog,engine,geometry,params,underBeams,minimum,slab,measure,parse,
    settings,showProduct,showGaps,board}=ctx;
  const design=code=>catalog.designs.find(d=>d.code===code);
  const rebuild=u=>geometry.exactProduct(catalog,engine,{...u,finish:state.colours[u.family]||u.finish},centre(u));
  const base=(state.adjusted||state.manual).map(rebuild);
  let list=base.slice(),index=Math.min(settings.active??0,Math.max(0,base.length-1));
  let editing=false,press,check,data;
  const controls=el('div',null,'manual-controls');
  const actions=el('div',null,'size-actions'),message=el('p');
  message.setAttribute('role','status');
  const precise=el('details'),form=el('form',null,'size-actions'),side=el('select'),value=el('input');
  precise.append(el('summary','Set an exact wall gap'),form);
  for(const name of sideNames)side.add(new Option(name,name));
  state.orientManual=()=>{
    for(const option of side.options)option.textContent=viewSide(option.value,board.viewPose);
  };
  state.orientManual();
  side.setAttribute('aria-label','Wall side');value.setAttribute('aria-label','Distance to wall');
  value.placeholder='Distance';value.inputMode='decimal';
  form.append(side,value,el('button','Set'));
  controls.append(message,actions,precise);panel.append(controls);
  const working={...frame,previewSlabs:true,underBeams,underDucts:true};
  const validate=()=>geometry.checkExact(working,list,params,slab,design(list[0].family).installationDrop,minimum);
  const save=()=>{
    if(check.issues.length)return;
    state.redo({[state.adjusted?'adjusted':'manual']:list,active:index,editing:null,family:list[0].family,selectedByUser:true});
  };
  const undo=()=>state.redo({editing:null,active:Math.max(0,Math.min(index,base.length-1))});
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
    list=target.list;index=target.index;edit();syncDraft();return true;
  };
  const rotate=()=>{
    remember();
    const u=list[index];
    list[index]=geometry.exactProduct(catalog,engine,{...u,rotated:!u.rotated},centre(u));
    edit();
  };
  const commit=button('Place here',save,'primary');
  const discard=button('Cancel',undo);
  const rotateBtn=button('Rotate 90°',rotate);
  function refresh(){
    check=validate();
    const bad=!!check.issues.length;
    showProduct(list);
    state.editing={units:list,index};
    data=showGaps(list,index,check,bad);
    commit.disabled=bad;
    message.classList.toggle('invalid',bad);
    message.textContent=bad?check.issues[0]:'Tap a gap to edit. Tap empty space to place, or drag the frame.'+(check.top!=null?' Top '+measure(check.top)+' · height review required.':'');
  }
  function edit(){
    if(!editing){
      editing=true;
      for(const node of panel.querySelectorAll('.sheet-summary,.post-notes,.finish-picker,.preview-choices,.review-checks'))node.remove();
      actions.replaceChildren(rotateBtn,discard,commit);
      precise.hidden=false;
    }
    refresh();
  }
  function move(x,y){
    if(!press)remember();
    list[index]={...list[index],x,y};edit();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const g=data.walls.find(g=>g.side===side.value);
    let target;
    try{target=parse(value.value);}catch{}
    if(!Number.isFinite(target)||target<0||!g?.end){
      message.textContent='Enter a distance to a visible wall.';return;
    }
    const sign=['Left','Top'].includes(g.side)?1:-1;
    const delta=sign*(target-g.mm),u=list[index];
    if(['Left','Right'].includes(g.side))move(u.x+delta,u.y);
    else move(u.x,u.y+delta);
    const actual=data.walls.find(v=>v.side===g.side);
    if(actual.wall!==g.wall||Math.abs(actual.mm-target)>1e-5){
      message.textContent='That gap crosses a corner. Check the new reference wall.';
      commit.disabled=true;
    }
  };
  state.focusUnit=i=>{
    index=i;state.active=i;
    data=showGaps(list,index,check,!!check.issues.length);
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
    move(snap(p.x-press.dx,u.w,frame.room.L,'x','w'),snap(p.y-press.dy,u.h,frame.room.W,'y','h'));
  }
  state.startProduct=(p,id)=>{
    const i=list.findIndex(u=>hit(u,p));
    if(!editing&&i<0)return false;
    const release=holdPanel(panel);
    if(!editing){state.selectTarget();state.focusUnit(i);}
    const u=list[index],inside=hit(u,p);
    press={id,p,inside,release,prior:editing?u:null,dx:inside?p.x-u.x:u.w/2,dy:inside?p.y-u.y:u.h/2};
    state.productPress=press;
    press.before=structuredClone({list,index,editing});
    if(!inside)at(p);
    return true;
  };
  state.moveProduct=(p,finish)=>{
    if(!press)return;
    const moved=Math.hypot(p.x-press.p.x,p.y-press.p.y)*screenScale(board.getScreenCTM())>=3;
    if(moved||!press.inside||press.moved){
      press.moved=true;at(p);
    }
    if(!finish)return;
    press.release();
    if(editing&&commit.disabled&&JSON.stringify(press.before.list)!==JSON.stringify(list)){
      pending.push(press.before);syncDraft();
    }
    state.productPress=press=null;
    if(editing&&!commit.disabled)save();
  };
  state.cancelProduct=()=>{
    if(!press)return;
    press.release();
    const {prior}=press;state.productPress=press=null;
    if(prior){list[index]=prior;refresh();}
    else if(editing)undo();
  };
  if(settings.editing){
    list=settings.editing.units.map(rebuild);
    index=settings.editing.index;
    edit();return;
  }
  if(!base.length||settings.add){
    if(base.length)showProduct(base);
    controls.hidden=true;
    const picker=sizePicker({...ctx,colours:state.colours,family:base[0]?.family,close:base.length?undo:null,onPick:spec=>{
      const u=geometry.exactProduct(catalog,engine,spec,{x:frame.room.L/2,y:frame.room.W/2});
      index=list.length;list.push(u);
      picker.remove();controls.hidden=false;
      list[index]=findProductSpace(frame,params,base,u,candidate=>{
        list[index]=candidate;
        return !validate().issues.length;
      })||u;
      edit();
    }});
    return;
  }
  check=validate();
  if(check.issues.length){
    if(settings.restore)throw Error('Saved placement needs review. '+check.issues[0]);
    edit();return;
  }
  if(state.adjusted)state.adjusted=base;else state.manual=base;
  state.active=index;
  message.textContent='Drag to move. Tap a portion to see its gaps.';
  if(state.adjusted)actions.append(rotateBtn);
  else actions.append(button('+ Add size',()=>state.redo({add:true})),rotateBtn,
    button('Remove',()=>state.redo({manual:base.filter((_,i)=>i!==index),active:0})));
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
    state.redo({[state.mode==='size'?'manual':'adjusted']:units,active:index??active,editing:null,family:units[0].family},working.underBeams);
  },'primary');
  footer.append(button('Reset',()=>{units=original;selected=-1;allow.checked=working.underBeams=underBeams;use('nearest');}),button('Cancel',close),apply);
  panel.prepend(body);
  board.style.cursor='';
  function close(){
    cancel();body.remove();state.alignment=null;state.alignPress=null;
    board.querySelector('[data-centre-points]')?.remove();
    showProduct(original);state.repaint();paintAreas();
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
  source('Nearest','nearest');source('Room walls','walls');
  if(frame.regions?.length)source('Marked area','mark');
  scope.onchange=()=>{
    index=scope.value==='all'?null:Number(scope.value);
    selected=-1;use('nearest');
  };
  function align(mode,value){
    try{units=geometry.alignProducts(units,index,refs,mode,value);refresh();}
    catch(err){status.textContent=err.message;status.className='error';apply.disabled=true;}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    let mm;
    try{mm=parse(input.value);}catch{}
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
    check=geometry.checkExact(working,units,params,slab,drop,minimum);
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
      input.setAttribute('aria-label',names[selected]+' gap in '+ctx.unit);
    }
    hint.textContent=selected<0?'Drag a + or tap it, then tap a wall, beam or duct.':
      names[selected]+' + selected. Tap a new edge or enter a gap in '+ctx.unit+'.';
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
    paintDimensions(board,frame,b,{walls:readings.filter(g=>g.mm>=0)},!!check.issues.length,measure,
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
  paintAreas();use('nearest');
}

const sideNames=['Left','Right','Top','Bottom'];

// The label and the inspector share this edit. Keep the picked reference
// fixed and only commit a translation after checking the entire layout.
function editProductGap(ctx,working,units,index,refs,side,commit,inCentre=false){
  const {geometry,measure,catalog,params,slab,minimum}=ctx;
  const box=geometry.alignmentBox(units,index);
  const reading=geometry.alignmentGaps(box,refs)[side];
  if(!reading.end||document.querySelector('dialog[open]'))return;
  const drop=catalog.designs.find(d=>d.code===units[0].family).installationDrop;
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
  if(neighbour!=null&&!inCentre){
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
      const next=geometry.alignProducts(units,moving,targets,edge,mm);
      const check=geometry.checkExact(working,next,params,slab,drop,minimum);
      if(check.issues.length){
        if(check.issues.some(s=>s.includes('marked area'))){
          const from=geometry.alignmentBox(units,moving);
          const limit=geometry.markedGapRange(working,from,geometry.alignmentGaps(from,targets)[edge]);
          if(limit)throw Error('This mark allows '+measure(limit.min)+' to '+measure(limit.max)+'. Resize or move the mark for more room.');
        }
        throw Error(check.issues[0]);
      }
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
    if(Math.abs(read()-reading.mm)>1e-6)commit(next,moving);
  };
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);preview();dialog.showModal();input.focus();input.select();
}
