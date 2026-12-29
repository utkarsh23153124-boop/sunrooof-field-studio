import {arcFrame} from './curves.js';
import {units as scales,formatLength,parseLength} from './model.js';
import {translatedMarks} from './marked-areas.js';
import {measureTargets,pickPoint,shortestGap,angleAt,pathInfo,screenAxes,positionFrames,distance,corners,guideEdges,readingCSV} from './plan-measure.js';

const ns='http://www.w3.org/2000/svg';
function draw(g,name,attrs,text){
  const node=document.createElementNS(ns,name);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  if(text!=null)node.textContent=text;
  g.append(node);return node;
}
function line(g,a,b,stroke,dash=''){
  draw(g,'line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke,'stroke-dasharray':dash,'stroke-width':dash?1.3:2.3});
}
function row(parent,name,value){
  const node=document.createElement('div'),label=document.createElement('span'),reading=document.createElement('strong');
  label.textContent=name;reading.textContent=value;node.append(label,reading);parent.append(node);
}
const fixed=n=>String(Number(n.toFixed(2)));
const letter=i=>i<26?String.fromCharCode(65+i):String(i+1);
const titles={distance:'Distance',gap:'Shortest gap',angle:'Angle',area:'Area'};
const teal='#006958',orange='#b44512';
const safePoint=p=>({x:p.x,y:p.y,name:p.name,type:p.type});

export function paintGuides(board,state){
  board.querySelector('[data-plan-guides]')?.remove();
  if(!state.guides.length)return;
  const group=draw(board,'g',{'data-plan-guides':'','pointer-events':'none'});
  for(const {start,end} of guideEdges(state.frame,state.guides)){
    const a=state.frame.world(start),b=state.frame.world(end);
    draw(group,'line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#7850ae','stroke-width':1.6,'stroke-dasharray':'9 4','vector-effect':'non-scaling-stroke'});
  }
}
export function openMeasure({state,board,panel,toggle,unit,preview,align=false,download}){
  const {frame}=state,units=preview?.panels3d?.map(d=>d.unit)||state.units||[];
  const {guides}=state;
  const collect=()=>measureTargets(frame,units,preview?.panels3d,guides);
  let targets=collect();
  const canPlace=!!(state.units?.length&&state.mode!=='approved'&&!state.editing&&!state.picking&&!state.adding&&!state.gapPreview);
  const previous=panel.scrollTop,root=document.createElement('section');
  root.className='measure-tools';
  root.innerHTML=`
    <div class="mt-top"><div class="mt-head"><strong>Measure</strong><select aria-label="Measurement unit"></select><button data-mt="done">Done</button></div>
    <div class="mt-tabs"><button data-mode="distance">Distance</button><button data-mode="gap">Gap</button><button data-mode="angle">Angle</button><button data-mode="area">Area</button></div></div>
    <p class="mt-help"></p>
    <div class="mt-snaps">
      <label><input type="checkbox" name="snap" checked>Snap</label>
      <label><input type="checkbox" name="panel">Panels</label>
      <label><input type="checkbox" name="edge">Edges only</label>
      <label><input type="checkbox" name="chain">Chain</label>
    </div>
    <div class="mt-value" aria-live="polite"></div>
    <div class="mt-buttons"><button data-mt="back">Undo point</button><button data-mt="new">New</button><button data-mt="pin">Keep</button></div>
    <details class="mt-guides">
      <summary>Alignment guides</summary>
      <p class="mt-info">Tap a point, or two for their midpoint. Frames and marked areas snap to guides until you leave placement.</p>
      <div class="mt-buttons"><button data-mt="vertical">↕ Vertical</button><button data-mt="horizontal">↔ Horizontal</button></div>
      <div class="mt-guide-list"></div>
    </details>
    <details class="mt-coords">
      <summary>Enter exact point</summary>
      <p>From the unrotated plan’s top left</p>
      <div class="mt-axes"><label>X · Right<input name="mx" placeholder="X"></label><label>Y · Down<input name="my" placeholder="Y"></label></div>
      <button data-mt="point">Add point</button>
      <p class="error" role="alert"></p>
    </details>
    <div class="mt-pins"></div>
    <label class="mt-export"><input type="checkbox" name="include">Include kept readings in PDF &amp; CAD</label>
    <button data-mt="csv">Download readings · CSV</button>
    <button data-mt="place" class="mt-place-open">Move, align &amp; space frames</button>
    <section class="mt-place" hidden>
      <label>Reference frame<select name="reference"></select></label>
      <div class="mt-group"></div>
      <div class="mt-buttons"><button data-mt="one">Only reference</button><button data-mt="all">Select all</button></div>
      <div class="mt-axes"><label>Move right<input name="dx" placeholder="0"></label><label>Move down<input name="dy" placeholder="0"></label></div>
      <p class="mt-info">Negative values move left or up.</p>
      <button data-mt="vector">Use A → B</button>
      <div class="mt-align">
        <strong>Align to reference</strong>
        <div class="mt-grid"><button data-align="xstart">Left</button><button data-align="xmid">Centre X</button><button data-align="xend">Right</button>
        <button data-align="ystart">Top</button><button data-align="ymid">Centre Y</button><button data-align="yend">Bottom</button></div>
        <div class="mt-buttons"><button data-align="xspace">Equal gaps ↔</button><button data-align="yspace">Equal gaps ↕</button></div>
      </div>
      <p class="mt-feedback" role="status"></p>
      <div class="mt-buttons"><button data-mt="cancel">Cancel</button><button data-mt="apply" class="primary" disabled>Apply</button></div>
    </section>
    <p class="mt-note">Plan view only. Kept readings clear when the layout changes or you leave placement.</p>`;
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)],btn=s=>$('[data-mt="'+s+'"]'),field=s=>$('[name="'+s+'"]');
  const handle=(s,run)=>{btn(s).onclick=run;};
  const picker=$('.mt-head select');
  for(const code of Object.keys(scales))picker.add(new Option(code==='ft-in'?'ft + in':code,code));
  picker.value=unit;
  const fmt=n=>formatLength(n,unit,unit==='mm'?2:4);
  const square=n=>fixed(n/scales[unit]**2)+' '+(unit==='ft-in'?'ft':unit)+'²';
  let mode='distance',points=[],hover=null,face=null,layer,pose=board.viewPose;
  const canKeep=!!(state.units?.length&&!state.editing&&!state.picking&&!state.adding&&!state.gapPreview);
  if(canKeep&&state.readingLayout!==state.units){
    state.readingLayout=state.units;state.readings=[];state.includeReadings=false;
  }
  const pinned=canKeep?state.readings:[];
  if(!canKeep)$('.mt-note').textContent='Temporary preview. Download kept readings before closing Measure.';
  field('include').checked=canKeep&&!!state.includeReadings;
  field('include').onchange=()=>{state.includeReadings=field('include').checked;};
  let candidate=null,action='move',lastMove=null;
  const axes=()=>screenAxes(frame,board.viewPose);
  const group=$('.mt-group'),ref=field('reference'),place=$('.mt-place');
  const chain=()=>mode==='distance'&&field('chain').checked;
  const complete=()=>points.length>=(mode==='angle'||mode==='area'?3:2);
  const active=()=>!complete()||mode==='area'||chain();
  function summary(type,ps){
    if(type==='angle')return fixed(angleAt(...ps))+'°';
    const info=pathInfo(ps);
    if(type==='area')return info.area?square(info.area):'Check outline';
    return fmt(info.length);
  }
  function report(error){
    const output=$('.mt-value');
    output.replaceChildren();
    const n=points.length,info=pathInfo(points);
    const hint=mode==='gap'?(face?'Pick the second edge.':'Tap two outlines to find the shortest gap.'):
      mode==='angle'?'Tap an arm, the vertex, then the other arm.':
      mode==='area'?'Tap corners in order. The last side closes automatically.':
      chain()?'Tap successive points to add each length.':n===1?'Tap the end point.':'Tap any two points on the plan.';
    $('.mt-help').textContent=error||(complete()&&!active()?'Tap another point to start again, or keep this reading.':hint);
    $('.mt-guides summary').textContent=guides.length?'Alignment guides · '+guides.length:'Alignment guides';
    $('.mt-help').classList.toggle('error',!!error);
    if(face)row(output,'First edge',face.name);
    if(n===1)row(output,'A',points[0].name||points[0].type);
    if(n===0&&!face)row(output,'Plan view','Ready');
    if(complete()){
      row(output,chain()?'Total length':titles[mode],summary(mode,points));
      if(mode==='area'&&info.area)row(output,'Perimeter',fmt(info.perimeter));
      if(mode==='area'&&!info.area)row(output,'Check points','Avoid crossing or doubling back');
    }
    if(n>=2&&mode!=='area'){
      const [a,b]=points.slice(-2).map(axes().to);
      if(mode==='angle')row(output,'AB · BC',fmt(distance(points[0],points[1]))+' · '+(n===3?fmt(distance(points[1],points[2])):'—'));
      else{
        if(chain())row(output,'Last segment',fmt(distance(a,b)));
        row(output,b.x>=a.x?'Horizontal →':'Horizontal ←',fmt(Math.abs(b.x-a.x)));
        row(output,b.y>=a.y?'Vertical ↓':'Vertical ↑',fmt(Math.abs(b.y-a.y)));
        if(distance(a,b)>1e-6)row(output,'From horizontal',fixed(Math.atan2(Math.abs(b.y-a.y),Math.abs(b.x-a.x))*180/Math.PI)+'°');
      }
    }
    if(n>1)points.slice(-3).forEach((p,i)=>row(output,letter(i+Math.max(0,n-3))+' · '+p.type,p.name||'On plan'));
    const last=points.at(-1);
    if(last?.edge?.rise){
      const edge=last.edge,c=arcFrame(edge);
      row(output,'Radius · Diameter',fmt(c.radius)+' · '+fmt(2*c.radius));
      row(output,'Arc length',fmt(4*c.radius*Math.atan(2*Math.abs(edge.rise)/edge.length)));
    }
    btn('pin').disabled=!complete()||mode==='area'&&!info.area;
    btn('new').disabled=btn('back').disabled=!n&&!face;
    btn('vector').hidden=n!==2||mode==='area';
    btn('csv').hidden=!pinned.length;
    $('.mt-export').hidden=!canKeep||!pinned.length;
    $('.mt-coords').hidden=mode==='gap';
    if(n===1)row(output,'Plan X · Y',fmt(points[0].x)+' · '+fmt(points[0].y));
    btn('horizontal').disabled=btn('vertical').disabled=!n||n>2;
    const guideList=$('.mt-guide-list');
    guideList.replaceChildren();
    for(const [i,g] of guides.entries()){
      row(guideList,'Guide '+(i+1),g.axis.toUpperCase()+' · '+fmt(g.value));
      const remove=document.createElement('button');
      remove.textContent='×';remove.setAttribute('aria-label','Remove guide '+(i+1));
      remove.onclick=()=>{guides.splice(i,1);updateGuides();};
      guideList.lastChild.append(remove);
    }
    const saved=$('.mt-pins');
    saved.replaceChildren();
    pinned.forEach(({type,ps},i)=>{
      row(saved,(i+1)+' · '+titles[type],summary(type,ps));
      const remove=document.createElement('button');
      remove.textContent='×';remove.setAttribute('aria-label','Remove reading '+(i+1));
      remove.onclick=()=>{pinned.splice(i,1);refresh();};
      saved.lastChild.append(remove);
    });
  }

  function paint(){
    layer?.remove();
    if(!root.isConnected)return;
    if(board.viewPose!==pose){
      pose=board.viewPose;hover=null;
      if(!place.hidden)resetMove();
      report();
    }
    const m=board.getScreenCTM();
    if(!m||!m.a&&!m.b)return;
    const inv=m.inverse();
    layer=draw(board,'g',{'data-measure-overlay':'','pointer-events':'none',transform:'matrix('+[inv.a,inv.b,inv.c,inv.d,inv.e,inv.f].join(' ')+')'});
    const px=p=>{const q=frame.world(p);return new DOMPoint(q.x,q.y).matrixTransform(m);};
    const bounds=board.ownerSVGElement.getBoundingClientRect();
    function tag(p,label,colour,offset=-21){
      const w=Math.min(bounds.width-12,Math.max(23,label.length*6.7+14));
      const x=Math.min(bounds.right-w/2-4,Math.max(bounds.left+w/2+4,p.x)),y=Math.min(bounds.bottom-14,Math.max(bounds.top+14,p.y+offset));
      draw(layer,'rect',{x:x-w/2,y:y-11,width:w,height:22,rx:6,fill:colour});
      draw(layer,'text',{x,y:y+4,'text-anchor':'middle','font-size':12,'font-weight':650,fill:'#fff'},label);
    }
    function dot(q,colour){
      draw(layer,'circle',{cx:q.x,cy:q.y,r:4.8,fill:colour,stroke:'white','stroke-width':1.8});
    }
    function path(ps,type,colour,id){
      const dots=ps.map(px);
      if(!dots.length)return;
      if(type==='area'&&dots.length>=3)draw(layer,'polygon',{points:dots.map(p=>p.x+','+p.y).join(' '),fill:colour,'fill-opacity':.12,stroke:colour,'stroke-dasharray':'5 3'});
      for(let i=1;i<dots.length;i++)line(layer,dots[i-1],dots[i],colour);
      if(dots.length===2&&type!=='area'&&!id){
        const [a,b]=dots,c={x:b.x,y:a.y};
        if(Math.abs(a.x-b.x)>6&&Math.abs(a.y-b.y)>6){line(layer,a,c,teal,'4 4');line(layer,c,b,teal,'4 4');}
      }
      dots.forEach((d,i)=>{
        dot(d,colour);
        if(!id&&dots.length<6)draw(layer,'text',{x:d.x+8,y:d.y+15,fill:colour,stroke:'#fff','paint-order':'stroke','stroke-width':3,'font-weight':700,'font-size':12},letter(i));
      });
      if(dots.length>=(type==='area'||type==='angle'?3:2)){
        const pt=type==='angle'?dots[1]:{x:(dots.at(-2).x+dots.at(-1).x)/2,y:(dots.at(-2).y+dots.at(-1).y)/2};
        tag(pt,(id?id+' · ':'')+summary(type,ps),colour);
      }
    }
    pinned.forEach(({type,ps},i)=>path(ps,type,'#345992',i+1));
    if(face)dot(px(face),teal);
    path(points,mode,teal);
    if(!place.hidden&&candidate?.regions)for(const [i,b] of candidate.regions.entries()){
      if(b!==frame.regions[i])draw(layer,'polygon',{points:corners(b).map(px).map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:teal,'stroke-dasharray':'5 4'});
    }
    if(hover){
      const q=px(hover);
      if(active()&&points.length&&mode!=='gap')line(layer,px(points.at(-1)),q,orange,'5 4');
      dot(q,orange);
      const live=active()&&points.length?fmt(distance(points.at(-1),hover))+' · ':'';
      tag(q,live+hover.type,orange,-39);
    }
    if(candidate)for(const [i,u] of candidate.units.entries()){
      if(u===units[i])continue;
      const colour=candidate.error?'#ac3318':teal;
      draw(layer,'polygon',{points:corners(u).map(px).map(p=>p.x+','+p.y).join(' '),fill:colour,'fill-opacity':.21,stroke:colour,'stroke-width':2.5,'stroke-dasharray':'7 3'});
    }
  }
  function refresh(error){report(error);paint();}
  function clear(){points=[];hover=face=null;refresh();}
  function choose(name){
    mode=name;
    for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===name));
    field('edge').parentNode.hidden=mode!=='gap';
    field('snap').parentNode.hidden=mode==='gap';
    field('chain').parentNode.hidden=mode!=='distance';
    field('panel').parentNode.hidden=!preview?.panels3d?.length;
    clear();panel.scrollTop=0;
  }
  const pick=(p,reach,free)=>{
    if(mode!=='gap'&&(free||!field('snap').checked))return {...p,type:'Free point'};
    return pickPoint(targets,p,reach,{gap:mode==='gap',panels:field('panel').checked,from:active()?points.at(-1):null,
      exclude:field('edge').checked?face?.edge:face?.target});
  };
  function tap(p,reach,free){
    const q=p.type==='Entered'?p:pick(p,reach,free);
    hover=null;
    if(mode==='gap'){
      if(!q)return refresh('Tap closer to an outline.');
      if(!face){points=[];face=q;}
      else{
        const edges=v=>field('edge').checked?[v.edge]:v.target.edges;
        const {a,b}=shortestGap(edges(face),edges(q),face,q);
        points=[{...a,name:face.name,type:'Edge'},{...b,name:q.name,type:'Edge'}];face=null;
      }
    }else{
      if(!active())points=[];
      if(points.length&&distance(points.at(-1),q)<1e-6)return refresh('Choose a different point.');
      if(mode==='area'&&points.length>=3&&distance(points[0],q)<1e-6)return refresh();
      points.push(q);
    }
    refresh();
  }
  function undo(){
    if(mode==='gap'){face=null;points=[];}
    else points.pop();
    hover=null;refresh();
  }
  for(const b of all('[data-mode]'))b.onclick=()=>choose(b.dataset.mode);
  handle('new',clear);handle('back',undo);
  handle('pin',()=>{pinned.push({ps:points.map(safePoint),type:mode});clear();panel.scrollTop=0;});
  handle('csv',()=>download(readingCSV(pinned)));
  handle('point',()=>{
    const warning=$('.mt-coords .error');
    try{
      const x=parseLength(field('mx').value,unit),y=parseLength(field('my').value,unit);
      if(x<0||y<0||x>frame.room.L||y>frame.room.W)throw Error('Point outside plan bounds.');
      warning.textContent='';
      tap({x,y,type:'Entered'});
      field('mx').value=field('my').value='';
      $('.mt-coords').open=false;panel.scrollTop=0;
    }catch(err){warning.textContent=err.message;}
  });
  function updateGuides(){
    targets=collect();paintGuides(board,state);refresh();
  }
  for(const dir of ['horizontal','vertical'])handle(dir,()=>{
    const vertical=(dir==='vertical')!==(board.viewPose.rotation%180!==0);
    const axis=vertical?'x':'y';
    const value=points.reduce((s,p)=>s+p[axis],0)/points.length;
    if(value<0||value>frame.room[vertical?'L':'W'])return refresh('Choose a point inside the room bounds.');
    if(!guides.some(g=>g.axis===axis&&Math.abs(g.value-value)<1e-6))guides.push({axis,value});
    updateGuides();
  });
  for(const name of ['panel','edge','chain'])field(name).onchange=clear;
  field('snap').onchange=()=>{hover=null;paint();};

  // Edits stay in the preview until the normal placement checks pass.
  function selected(){return all('.mt-group input:checked').map(box=>Number(box.value));}
  function markSelection(ids){
    for(const box of all('.mt-group input')){
      box.disabled=box.value===ref.value;
      box.checked=box.disabled||ids.includes(Number(box.value));
    }
    resetMove();paint();
  }
  function resetMove(){
    candidate=lastMove=null;action='move';
    field('dx').value=field('dy').value='';
    btn('apply').disabled=true;
    $('.mt-feedback').textContent='';
    for(const b of all('[data-align]'))b.setAttribute('aria-pressed','false');
  }
  function propose(kind,offset){
    const status=$('.mt-feedback');
    const indices=selected(),index=Number(ref.value);
    candidate=null;lastMove=null;
    btn('apply').disabled=true;
    action=kind;
    for(const b of all('[data-align]'))b.setAttribute('aria-pressed',String(b.dataset.align===action));
    try{
      if(action!=='move'){
        field('dx').value=field('dy').value='';
        if(indices.length<2)throw Error('Select another frame to align.');
      }else{
        const read=k=>field(k).value.trim()?parseLength(field(k).value,unit):0;
        lastMove=offset||{x:read('dx'),y:read('dy')};
        if(!Number.isFinite(lastMove.x+lastMove.y))throw Error('Enter a distance.');
      }
      const next=positionFrames(units,index,indices,axes(),action,lastMove);
      if(!next.some((u,i)=>distance(u,units[i])>1e-6))throw Error('No change in position.');
      const moved=translatedMarks(frame,units,next);
      const error=moved.error||state.checkAreas(moved.regions,next).issues[0];
      candidate={units:next,regions:moved.regions,index,error};
      if(error)throw Error(error);
      status.textContent='Preview ready. Apply to update the plan.';
      btn('apply').disabled=false;
    }catch(err){status.textContent=err.message;}
    status.classList.toggle('error',btn('apply').disabled);
    paint();
  }
  function writeMove({x,y}){
    const display=n=>unit==='ft-in'?formatLength(n,unit,6).replace('−','-'):String(Number((n/scales[unit]).toFixed(7)));
    field('dx').value=display(x);field('dy').value=display(y);
  }
  picker.onchange=()=>{
    if(!place.hidden&&action==='move'&&!lastMove&&(field('dx').value||field('dy').value)){
      picker.value=unit;return;
    }
    const pending=['mx','my'].filter(k=>field(k).value.trim());
    try{
      const converted=pending.map(k=>formatLength(parseLength(field(k).value,unit),picker.value,8));
      pending.forEach((k,i)=>field(k).value=converted[i]);
    }catch{
      picker.value=unit;$('.mt-coords').open=true;
      $('.mt-coords .error').textContent='Finish the point before changing units.';return;
    }
    unit=picker.value;
    if(lastMove)writeMove(lastMove);
    refresh();
  };
  btn('place').hidden=!canPlace;
  if(canPlace){
    units.forEach((u,i)=>{
      const name='Frame '+(i+1)+' · '+u.code;
      ref.add(new Option(name,i));
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.value=i;box.onchange=()=>{resetMove();paint();};
      label.append(box,name);group.append(label);
    });
    ref.value=String(Math.min(state.active||0,units.length-1));
    ref.onchange=()=>markSelection(selected());
    if(units.length===1){
      group.hidden=$('.mt-align').hidden=btn('all').parentNode.hidden=true;
    }
    handle('one',()=>markSelection([]));handle('all',()=>markSelection(units.map((_,i)=>i)));
    handle('place',()=>{
      hover=null;place.hidden=false;root.classList.add('positioning');
      $('.mt-head strong').textContent='Move & align';
      markSelection([]);
      panel.scrollTop=0;
    });
    for(const b of all('[data-align]'))b.onclick=()=>propose(b.dataset.align);
    for(const k of ['dx','dy'])field(k).oninput=()=>propose('move');
    handle('vector',()=>{
      const [a,b]=points.map(axes().to),delta={x:b.x-a.x,y:b.y-a.y};
      writeMove(delta);propose('move',delta);
    });
    handle('apply',()=>{
      if(!candidate||candidate.error||btn('apply').disabled)return;
      const {units:next,index,regions}=candidate;
      close();
      state.redo({regions,[state.mode==='size'?'manual':'adjusted']:next,active:index,editing:null,family:next[0].family,selectedByUser:true});
    });
    handle('cancel',()=>{
      if(align){close();return;}
      place.hidden=true;root.classList.remove('positioning');
      $('.mt-head strong').textContent='Measure';
      resetMove();refresh();
    });
  }
  function close(){
    state.measure=null;
    root.remove();layer?.remove();
    panel.classList.remove('measuring');panel.scrollTop=previous;
    toggle.setAttribute('aria-pressed','false');
    board.ownerSVGElement.style.cursor='';
    state.repaint?.();
  }
  handle('done',close);
  panel.append(root);panel.classList.add('measuring');panel.scrollTop=0;
  toggle.setAttribute('aria-pressed','true');
  board.ownerSVGElement.style.cursor='crosshair';
  state.measure={close,paint,undo,tap:(...args)=>{if(place.hidden)tap(...args);},
    hover:(p,reach,free)=>{
      if(!place.hidden)return;
      hover=p?pick(p,reach,free):null;paint();
    }};
  choose('distance');
  if(align&&canPlace)btn('place').click();
}
