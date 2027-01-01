import {segmentPoints} from './footprints.js';
import {wallWinding} from './openings.js';
import {planeNames,usablePair,planeClosed,planeGeometry,gapFromWall} from './plane-points.js';
import {circular,pointTypes,nextPointId,pointCode,pointLocation,planeEntries,newPlanePoint,pointSummary,pointBounds,pointIssue,pointPosition,bindPoint,oppositeGap,wallFace} from './kitchen.js';
import {along,formatLength,gapTypes,heightReferences,roomHeight} from './model.js';

const el=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
};
const btn=(label,click,cls)=>{
  const b=el('button',label,cls);b.type='button';b.onclick=click;return b;
};
const svg=(parent,tag,attrs,text)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!=null)n.textContent=text;
  parent.append(n);return n;
};
function diagram(host,x,y,width,height,pad,title){
  host.replaceChildren();
  return svg(host,'svg',{viewBox:[x-pad,y-pad,width+2*pad,height+2*pad].join(' '),'aria-label':title});
}
function line(g,a,b,color,width){
  return svg(g,'line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:color,'stroke-width':width,'stroke-linecap':'round'});
}
function caption(g,x,y,text,size,color='#13483f'){
  return svg(g,'text',{x,y,fill:color,'font-size':size,'font-weight':650,'text-anchor':'middle',
    'dominant-baseline':'central',stroke:'#fff','stroke-width':size*.19,'paint-order':'stroke'},text);
}
function drawPlan(host,walls,scene,face,points,choose){
  const xs=walls.flatMap(w=>[w.start.x,w.end.x]),ys=walls.flatMap(w=>[w.start.y,w.end.y]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,k=Math.max(w,h)/260;
  const g=diagram(host,x,y,w,h,36*k,'Room plan · select a wall');
  for(const path of scene.paths){
    if(!path.feature||path.points.length<2)continue;
    svg(g,path.closed?'polygon':'polyline',{points:path.points.map(q=>q.x+','+q.y).join(' '),fill:path.closed?'#e4ece9':'none',stroke:'#93aba4','stroke-width':k});
  }
  for(const wall of walls){
    const {start:a,end:b,index:i}=wall,on=i===face.wall;
    const group=svg(g,'g',{cursor:wall.rise?'default':'pointer'});
    line(group,a,b,on?'#087762':'#7b918b',(on?6:2)*k);
    if(!wall.rise){
      const dx=(b.x-a.x)/wall.length,dy=(b.y-a.y)/wall.length;
      const cx=(a.x+b.x)/2+face.winding*dy*18*k,cy=(a.y+b.y)/2-face.winding*dx*18*k;
      caption(group,cx,cy,'W'+(i+1),15*k,on?'#087762':'#425d55');
      line(group,a,b,'transparent',24*k);
      group.onclick=()=>choose(i);
      if(on){
        const [l,r]=face.winding===1?[a,b]:[b,a];
        for(const [pt,name] of [[l,'L'],[r,'R']]){
          svg(group,'circle',{cx:pt.x,cy:pt.y,r:10*k,fill:'#125849',stroke:'#fff','stroke-width':k});
          const tag=caption(group,pt.x,pt.y,name,12*k,'white');tag.setAttribute('stroke','none');
        }
      }
    }
  }
  for(const {feature:f} of scene.notes){
    if(!f||!gapTypes.has(f.kind)||!walls[f.wall])continue;
    const wall=walls[f.wall],a=along(wall,f.run),b=along(wall,f.run+f.span);
    const mark=line(g,a,b,f.kind==='Door'?'#b87335':'#619ac2',5*k);
    mark.setAttribute('pointer-events','none');
    if(f.destination){
      const q=along(wall,f.run+f.span/2,face.winding*15*k);
      const name=caption(g,q.x,q.y,f.destination,11*k);
      name.setAttribute('pointer-events','none');
    }
  }
  for(const p of points){
    if(pointIssue(p,face))continue;
    const {x:cx,y:cy}=pointPosition(p,face,walls[face.wall]);
    svg(g,'circle',{cx,cy,r:k*5,fill:circular(p.type)?'#126aaf':'#bc6717',stroke:'white','stroke-width':k});
  }
}
export function drawElevation(host,face,points,fmt=formatLength,choose,active){
  const {wallLength:w,wallHeight:h}=face,k=Math.max(w,h)/420;
  const g=diagram(host,0,0,w,h,30*k,'W'+(face.wall+1)+' · inside wall elevation');
  const rect=(x,y,width,height,fill,stroke)=>svg(g,'rect',{x,y,width,height,fill,stroke,'stroke-width':k*1.5});
  rect(0,0,w,h,'white','#364942');
  caption(g,w/2,-15*k,fmt(w),14*k);
  const vert=caption(g,-16*k,h/2,fmt(h),14*k);
  vert.setAttribute('transform','rotate(-90 '+(-16*k)+' '+h/2+')');
  for(const s of face.shapes){
    const y=h-s.bottom-s.height;
    rect(s.left,y,s.width,s.height,s.opening?'#eff5fa':'#d9eee4',s.opening?'#8aa9bc':'#77a995');
    if(s.width>26*k&&s.height>14*k){
      const label=s.kind==='Door'?s.label.replace('Door → ',''):s.label;
      const title=caption(g,s.left+s.width/2,y+s.height/2,label,Math.min(14*k,Math.max(10*k,s.width*1.7/label.length)));
      svg(title,'title',{},s.label);
    }
  }
  for(const f of face.fittings||[]){
    const run=f.shape==='run',color='#79529b';
    if(run)line(g,{x:f.left,y:h-f.bottom},{x:f.width,y:h-f.height},color,2*k);
    else rect(f.left,h-f.bottom-f.height,f.width,f.height,'none',color);
    const mid=run?(f.left+f.width)/2:f.left+f.width/2;
    const y=h-(run?(f.bottom+f.height)/2:f.bottom+f.height/2);
    const label=caption(g,Math.max(30*k,Math.min(w-30*k,mid)),y,f.label.slice(0,15),10*k);
    svg(label,'title',{},f.label);
  }
  const rows=[];
  for(const p of points){
    if(pointIssue(p,face))continue;
    const b=pointBounds(p,w,h),x=b.left,y=h-b.bottom-b.height,cx=x+b.width/2,cy=y+b.height/2;
    const round=circular(p.type),color=round?'#136fa1':'#ae5716';
    if(p===active){
      const start=p.side==='left'?0:w,end=p.side==='left'?x:x+b.width;
      const from=p.vertical==='floor'?h:0,to=p.vertical==='floor'?y+b.height:y;
      for(const [a,z] of [[{x:start,y:cy},{x:end,y:cy}],[{x:cx,y:from},{x:cx,y:to}]]){
        const span=Math.hypot(z.x-a.x,z.y-a.y);
        if(span<k)continue;
        const angle=Math.atan2(z.y-a.y,z.x-a.x)*180/Math.PI;
        line(g,a,z,color,1.6*k).setAttribute('stroke-dasharray',4*k+' '+3*k);
        svg(g,'circle',{cx:a.x,cy:a.y,r:2.8*k,fill:color});
        svg(g,'path',{d:'M-8 -4L0 0L-8 4Z',fill:color,
          transform:'translate('+z.x+' '+z.y+') rotate('+angle+') scale('+Math.min(k,span/10)+')'});
      }
      if(p.gap>70*k)caption(g,(start+end)/2,cy-10*k,fmt(p.gap),12*k,color);
      if(p.offset>62*k)caption(g,cx,(from+to)/2,fmt(p.offset),12*k,color);
    }
    const mark=round?svg(g,'circle',{cx,cy,r:b.width/2,fill:'#d9f1ff',stroke:color,'stroke-width':1.6*k}):
      rect(x,y,b.width,b.height,'#ffedd8',color);
    const tx=Math.max(19*k,Math.min(w-19*k,cx));
    let ty=y>24*k?y-12*k:y+b.height+12*k;
    for(let i=0;i<points.length&&rows.some(a=>Math.abs(tx-a.x)<44*k&&Math.abs(ty-a.y)<15*k);i++)ty+=16*k;
    rows.push({x:tx,y:ty});
    if(Math.abs(ty-cy)>b.height/2+18*k)line(g,{x:cx,y:cy},{x:tx,y:ty},color,k);
    const label=caption(g,tx,ty,pointCode(p),13*k,color);
    if(choose)for(const n of [mark,label]){n.setAttribute('cursor','pointer');n.onclick=()=>choose(p);}
  }
  caption(g,0,h+15*k,'L',14*k);caption(g,w,h+15*k,'R',14*k);
}
export function drawSurface(host,walls,entries,fmt,refs,active,select){
  const outline=walls.flatMap(w=>segmentPoints(w));
  const xs=outline.map(p=>p.x),ys=outline.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,k=Math.max(w,h)/375;
  const g=diagram(host,x,y,w,h,40*k,'Plan from above');
  const coords=pts=>pts.map(p=>p.x+','+p.y).join(' ');
  const colors=['#11695d','#9f4f11'];
  const wind=wallWinding(walls);
  for(const wall of walls){
    const i=refs.indexOf(wall.index),color=colors[i]||'#849e98';
    svg(g,'polyline',{points:coords(segmentPoints(wall)),fill:'none',stroke:color,'stroke-width':(i<0?2:5)*k});
    if(wall.rise)continue;
    const q=along(wall,wall.length/2,-wind*18*k);
    caption(g,q.x,q.y,'W'+(wall.index+1),16*k,color);
  }
  for(const entry of entries){
    if(entry.issue)continue;
    const {point:p,center,shape,readings,round}=entry,chosen=p===active;
    if(chosen)for(const [i,{start:a,end:b,gap}] of readings.entries()){
      const color=colors[i];
      line(g,a,b,color,k*2).setAttribute('stroke-dasharray',5*k+' '+3*k);
      for(const q of [a,b])svg(g,'circle',{cx:q.x,cy:q.y,r:2.5*k,fill:color});
      if(gap>60*k)caption(g,(a.x+b.x)/2,(a.y+b.y)/2,fmt(gap),14*k,color);
    }
    const color=round?'#106698':'#985420';
    const attrs={fill:round?'#d0edff':'#ffddaf',stroke:color,'stroke-width':k*1.7};
    const mark=round?svg(g,'circle',{cx:center.x,cy:center.y,r:shape.radius,...attrs}):
      svg(g,'polygon',{points:coords(shape.points),...attrs});
    const tx=Math.max(x+22*k,Math.min(x+w-22*k,center.x+42*k));
    const ty=center.y+(center.y-y>40*k?-23:23)*k;
    line(g,center,{x:tx,y:ty},color,k);
    const label=caption(g,tx,ty,pointCode(p),14*k,color);
    if(select&&!chosen)for(const node of [mark,label]){
      node.setAttribute('cursor','pointer');node.onclick=()=>select(p);
    }
  }
}
export function printSurfaces(host,walls,details){
  for(const [surface,name] of Object.entries(planeNames)){
    const entries=planeEntries(walls,details,surface);
    if(!entries.length)continue;
    const section=el('section',null,'k-print'),chart=el('div');
    section.append(el('h3',name+' plan · EPT'),chart);
    drawSurface(chart,walls,entries,formatLength,[]);
    for(const {point,issue} of entries)section.append(el('p',pointSummary(point)+(issue?' · '+issue:'')));
    host.append(section);
  }
}

export function printKitchen(host,views){
  for(const face of views){
    const section=el('section',null,'k-print');
    section.append(el('h3','W'+(face.wall+1)+' · EPT · Left '+face.left+' / Right '+face.right));
    const chart=el('div');section.append(chart);
    drawElevation(chart,face,face.points);
    for(const p of face.points)section.append(el('p',pointSummary(p)+' '+(pointIssue(p,face)||'')));
    host.append(section);
  }
}

export function editPoints({walls,scene,objects,details,measure,put,inputMm,attachFieldUnit,fieldUnit,setEntryUnit,preview,save,initial,onFinish,work,revision,restoreField,temporary,photo}){
  const dialog=document.getElementById('kitchenSheet'),q=id=>dialog.querySelector('#'+id);
  const straight=walls.filter(w=>!w.rise);
  const points=()=>details.ept||[];
  const existing=points().find(p=>p.id===initial.point);
  let wall=straight.find(w=>w.index===(existing?.wall??initial.wall))||straight[0],face;
  let editing=null,draft=null,dirty=false;
  let surface=existing?.surface||(!initial.type&&!existing&&points()[0]?.surface)||'wall';
  dialog.innerHTML=`
    <header><h2 id="eptTitle">Electrical &amp; plumbing</h2><button id="kKeep" type="button" hidden>Save for later</button><button type="button" id="kClose">Done</button></header>
    <div class="k-body">
      <section class="k-views">
        <div class="k-surface-row">
          <div id="kSurface" class="k-choice" role="group" aria-label="Point location">
            <button type="button" data-surface="wall">Wall</button>
            <button type="button" data-surface="floor">Floor</button>
            <button type="button" data-surface="ceiling">Ceiling</button>
          </div>
          <button type="button" id="k3d">3D</button>
        </div>
        <div class="k-wall-row"><label>Wall<select id="kWall"></select></label><span id="kOrientation"></span></div>
        <nav><button type="button" id="kShowPlan">Plan</button><button type="button" id="kShowFront">Elevation</button></nav>
        <div class="k-charts">
          <figure><figcaption>Plan · Tap a wall</figcaption><div id="kPlan"></div></figure>
          <figure><figcaption><span id="kCaption"></span><button type="button" id="kExpand" aria-label="Enlarge elevation" aria-pressed="false">⤢</button></figcaption><div id="kFront"></div></figure>
        </div>
        <div id="kReadout"></div>
      </section>
      <section class="k-tools">
        <small id="kWork" hidden role="status"></small>
        <form id="kForm" novalidate>
          <div class="k-type"><label>Point type<select id="kType"></select></label>
            <label>All units<select id="kUnits"></select></label></div>
          <h3 id="kHeading"></h3>
          <label id="kCustom">Point name<input id="kName" maxlength="48" autocomplete="off"></label>
          <div id="kSide" class="k-choice" role="group" aria-label="Measure from which corner?"></div>
          <div class="k-distance">
          <label class="k-ref" hidden>Wall A<select id="kFirst"></select></label>
          <label><span id="kSideText">Gap to edge</span><input id="kGap" type="text" data-length data-min-mm="0" required autocomplete="off"></label>
          </div>
          <div id="kVertical" class="k-choice" role="group" aria-label="Measure from which level?"></div>
          <div class="k-distance">
          <label class="k-ref" hidden>Wall B<select id="kSecond"></select></label>
          <label><span id="kVerticalText">Floor to bottom edge</span><input id="kOffset" type="text" data-length data-min-mm="0" required autocomplete="off"></label>
          </div>
          <div class="k-size">
            <label><span id="kWidthText">Width</span><input id="kWidth" type="text" data-length data-min-mm="0.01" required autocomplete="off"></label>
            <label id="kHeightField"><span id="kHeightText">Height</span><input id="kHeight" type="text" data-length data-min-mm="0.01" required autocomplete="off"></label>
          </div>
          <div id="kStatus" role="status"></div>
          <div class="k-actions">
            <button type="button" id="kCancel">Cancel</button>
            <button type="button" id="kCorrect" hidden>Use these numbers as mm</button>
            <button class="primary" id="kSave" type="submit">Save point</button>
          </div>
        </form>
        <div id="kList"></div>
      </section>
    </div>`;
  dialog.classList.remove('k-expanded');
  q('kExpand').onclick=()=>{
    const enlarged=dialog.classList.toggle('k-expanded');
    q('kExpand').setAttribute('aria-pressed',enlarged);
    q('kExpand').textContent=enlarged?'−':'⤢';
    if(enlarged)q('kFront').closest('figure').scrollIntoView({block:'nearest'});
  };
  dialog.dataset.view='front';
  let openCad=false;
  dialog.onclose=()=>{dialog.replaceChildren();onFinish(openCad);};
  const say=(en,hi)=>document.documentElement.lang==='hi'?hi:en;
  const workNote=text=>{q('kWork').hidden=!text;q('kWork').textContent=text;};
  const forget=()=>{
    try{work.write(null);q('kKeep').hidden=true;workNote('');return true;}
    catch{workNote(say('Draft changed in another tab. Reopen the room.','दूसरे टैब में बदलाव हुआ है। कमरा फिर खोलें।'));return false;}
  };
  const canDiscard=()=>!dirty||(!work.current()?
    confirm(say('Another tab saved newer readings. Close this edit and keep the newer draft?','दूसरे टैब में नए नाप सेव हुए हैं। इस बदलाव को छोड़कर नए नाप रखें?')):
    confirm(say('Discard unsaved point measurements?','इस पॉइंट के बिना सेव किए हुए नाप हटाएँ?'))&&forget());
  const finish=()=>{if(canDiscard())dialog.close();};
  q('kClose').onclick=finish;
  dialog.oncancel=e=>{e.preventDefault();finish();};
  if(!straight.length||!roomHeight(details)){
    q('kList').before(q('kStatus'));q('kForm').hidden=true;dialog.querySelector('.k-views').hidden=true;
    q('kStatus').textContent=!straight.length?'Draw a straight wall first.':'Set the room height first.';
    let pending=true;
    try{pending=work.read();}catch{}
    if(pending)showStale();
    dialog.showModal();return;
  }
  if(!['both','kitchen'].includes(details.purpose)){
    dialog.querySelector('.k-views').append(el('small','Saving this point enables both kitchen and ceiling tools.'));
  }
  const form=q('kForm'),type=q('kType'),list=q('kList'),status=q('kStatus');
  let side='left',vertical='floor';
  for(const w of straight)q('kWall').add(new Option('',w.index));
  for(const [id,[label]] of Object.entries(pointTypes))type.add(new Option(label,id));
  const fields=['kGap','kOffset','kWidth','kHeight'].map(q);
  for(const input of fields)attachFieldUnit(input);
  const units=q('kUnits'),correct=q('kCorrect');
  for(const opt of fields[0].parentElement.querySelector('.field-unit').options)units.add(new Option(opt.text,opt.value));
  units.add(new Option('Mixed','',false,false));units.lastChild.disabled=true;
  // An initial unit selection applies to the whole empty form. Later, a
  // field picker can override just one tape reading. Never reparse on conversion.
  let tapeUnit=fieldUnit(fields[0]);
  const fmt=mm=>formatLength(mm,tapeUnit);
  const compact=matchMedia('(max-width:650px)');
  function wallLabels(){
    const counts=new Map();
    for(const p of points())if(!p.surface)counts.set(p.wall,(counts.get(p.wall)||0)+1);
    for(const opt of q('kWall').options){
      const i=Number(opt.value);
      const length=fmt(walls[i].length);
      const tally=(counts.get(i)||0)+' EPT';
      opt.text='W'+(i+1)+' · '+(!counts.size?length:compact.matches?tally:length+' · '+tally);
    }
  }
  compact.addEventListener('change',wallLabels);
  dialog.addEventListener('close',()=>compact.removeEventListener('change',wallLabels),{once:true});
  wallLabels();
  function syncUnits(){
    const active=fields.filter(f=>!f.disabled);
    units.value=active.every(f=>fieldUnit(f)===fieldUnit(active[0]))?fieldUnit(active[0]):'';
    units.classList.toggle('mixed',!units.value);
    if(units.value&&tapeUnit!==units.value){
      tapeUnit=units.value;
      wallLabels();
    }
  }
  form.addEventListener('point-unit',e=>{
    if(fields.every(f=>!f.value.trim()||f===e.target)){
      for(const f of fields)if(f!==e.target&&!f.value.trim())setEntryUnit(f,fieldUnit(e.target));
    }
    refresh();
  });
  units.onchange=()=>{
    const values=fields.map(inputMm);
    const bad=fields.find((f,i)=>!f.disabled&&f.value.trim()&&!Number.isFinite(values[i]));
    if(bad){syncUnits();bad.focus();bad.reportValidity();return;}
    fields.forEach((f,i)=>{
      setEntryUnit(f,units.value);put(f,Number.isFinite(values[i])?values[i]:null);
    });
    refresh();
  };
  correct.onclick=()=>{
    readings.clear();
    for(const f of fields)if(!f.disabled&&fieldUnit(f)!=='mm'&&bareNumber(f)){
      const mm=Number(f.value);setEntryUnit(f,'mm');put(f,mm);
    }
    dirty=true;refresh();
  };
  const bareNumber=f=>/^\d+(?:\.\d+)?$/.test(f.value.trim());
  const readings=new Map();
  const guide=f=>form.dispatchEvent(new CustomEvent('point-guide',{bubbles:true,detail:f}));
  const width=()=>inputMm(q('kWidth')),height=()=>circular(type.value)?width():inputMm(q('kHeight'));
  const nextId=()=>nextPointId(points());
  const onSurface=p=>flat()?p.surface===surface:p.wall===wall.index;
  const inWall=()=>points().filter(onSurface);
  const flat=()=>surface!=='wall';
  const references=[q('kFirst'),q('kSecond')];
  const gaps=[q('kGap'),q('kOffset')];
  const refIndices=()=>references.map(sel=>sel.value===''?-1:Number(sel.value));
  const variants=new Map();
  const available=planeClosed(walls)&&straight.some(w=>usablePair(straight[0],w));
  for(const sel of references)for(const w of straight)sel.add(new Option('W'+(w.index+1),w.index));
  function setPair(first,second,exact=false){
    const [a,b]=references;
    a.value=String(first);
    for(const option of b.options)option.disabled=!usablePair(walls[first],walls[Number(option.value)]);
    const candidates=straight.filter(w=>usablePair(walls[first],w));
    const best=candidates.find(w=>Math.abs(Math.cos((w.angle-walls[first].angle)*Math.PI/180))<1e-6)||candidates[0];
    b.value=String(usablePair(walls[first],walls[second])?second:exact?-1:best?.index);
  }
  function changeRef(i){
    const before=[Number(form.dataset.first),Number(form.dataset.second)];
    if(i===0)setPair(...refIndices());
    const current=refIndices();
    const fit=draft?planeGeometry(draft,walls,details):null;
    const rotated=before[0]!==current[0]&&!circular(type.value)&&
      (!walls[before[0]]||usablePair(walls[before[0]],walls[current[0]]));
    for(const [j,f] of gaps.entries()){
      if(before[j]===current[j]&&!rotated)continue;
      const w=walls[current[j]];
      put(f,fit&&!rotated&&w?gapFromWall(fit,w,wallWinding(walls)):null);
    }
    dirty=true;refresh();guide(gaps[i]);
  }
  references.forEach((s,i)=>s.onchange=()=>changeRef(i));
  const locationButtons=[...q('kSurface').querySelectorAll('button')];
  for(const b of locationButtons)b.onclick=()=>{
    const next=b.dataset.surface;
    if(next===surface)return;
    if(!form.hidden){
      // Do not reinterpret a height on a wall as a second plan gap.
      variants.set(surface,{type:type.value,name:q('kName').value,readings:[...readings],
        values:fields.map(f=>({value:f.value,mm:inputMm(f),unit:fieldUnit(f)})),pair:refIndices()});
      const previous=variants.get(next);
      // Older drafts stored only dimensions and wall references. Newer ones
      // retain the point those dimensions describe, including unfinished gaps.
      if(Object.hasOwn(pointTypes,previous?.type))type.value=previous.type;
      if(typeof previous?.name==='string')q('kName').value=previous.name;
      readings.clear();
      for(const [k,v] of previous?.readings??[])readings.set(k,v);
      fields.forEach((f,i)=>{
        const saved=previous?.values[i];
        if(saved)setEntryUnit(f,saved.unit);
        put(f,Number.isFinite(saved?.mm)?saved.mm:null);
        if(saved?.value&&!Number.isFinite(saved.mm)){
          f.value=saved.value;f.setCustomValidity('Check the size and gaps.');
        }
      });
      if(previous)setPair(...previous.pair,true);
      else if(!flat())setPair(wall.index);
      dirty=dirty||!!editing;
    }else if(!flat())setPair(wall.index);
    surface=next;dialog.dataset.view='front';
    renderList();refresh();if(!form.hidden)guide(q('kGap'));
  };
  function showSurface(){
    dialog.dataset.surface=form.dataset.surface=surface;
    for(const b of locationButtons)b.setAttribute('aria-pressed',b.dataset.surface===surface);
    dialog.querySelector('.k-wall-row').hidden=dialog.querySelector('nav').hidden=flat();
    q('kSide').hidden=q('kVertical').hidden=flat();
    for(const sel of references)sel.parentElement.hidden=!flat();
    if(!flat())q('kCaption').textContent='W'+(wall.index+1)+' · Facing wall from inside';
    else{
      const [first,second]=refIndices();
      Object.assign(form.dataset,{first,second,wind:face.winding,
        angleA:walls[first]?.angle??0,angleB:walls[second]?.angle??90});
      q('kCaption').textContent=planeNames[surface]+' plan · View from above';
    }
  }
  function renderSurface(){
    const entries=planeEntries(walls,{...details,ept:points().filter(p=>!draft||p!==editing).concat(draft||[])},surface);
    const refs=form.hidden?[]:refIndices();
    drawSurface(q('kFront'),walls,entries,fmt,refs,draft,p=>edit(p));
    q('kReadout').textContent=draft?pointSummary(draft,fmt):
      form.hidden?planeNames[surface]+' · '+entries.length+' EPT':
      !available?'Close the room and choose two non-parallel straight walls.':
      'Measure straight from each wall to the nearest edge.';
    if(!form.hidden&&!circular(type.value))q('kReadout').append(el('div','Width runs along wall A. Depth runs across it.','k-axis'));
  }

  function loadWall(i){
    readings.clear();wall=walls[i];q('kWall').value=String(i);
    face=wallFace(walls,i,objects,details);
    q('kOrientation').textContent='Left · '+face.left+'     /     Right · '+face.right;
    q('kCaption').textContent='W'+(i+1)+' · Facing wall from inside';
    dialog.dataset.view='front';
  }
  function choose(i){
    loadWall(i);
    if(!form.hidden&&editing)dirty=true;
    renderList();refresh();if(!form.hidden)guide(q('kGap'));
  }
  q('kWall').onchange=e=>choose(Number(e.target.value));
  q('kShowPlan').onclick=()=>dialog.dataset.view='plan';
  q('kShowFront').onclick=()=>dialog.dataset.view='front';
  function toggle(horizontal,value){
    const input=q(horizontal?'kGap':'kOffset'),size=horizontal?width():height();
    const old=horizontal?side:vertical;
    if(old!==value){
      const gap=inputMm(input),span=horizontal?face.wallLength:face.wallHeight;
      const other=oppositeGap(span,gap,size);
      // Unfinished readings stay tied to their actual reference. Switching
      // back restores them, even if the user changed the tape unit meanwhile.
      if(other==null)readings.set(old,{gap,text:input.value,unit:fieldUnit(input)});
      else {readings.delete(old);readings.delete(value);}
      const saved=readings.get(value);
      put(input,other??(Number.isFinite(saved?.gap)?saved.gap:null));
      if(other==null&&saved?.text&&!Number.isFinite(saved.gap)){
        setEntryUnit(input,saved.unit);input.value=saved.text;
        input.setCustomValidity('Check the size and gaps.');
      }
      if(horizontal)side=value;else vertical=value;
      dirty=dirty||!!editing;
    }
    dialog.dataset.view='front';
    refresh();
    if(document.activeElement===input)guide(input);
    else input.focus({preventScroll:true});
    input.select();
  }
  function switches(id,options,selected){
    const host=q(id);
    for(const [key,label] of options){
      let b=host.querySelector('[data-ref="'+key+'"]');
      if(!b){b=btn(label,()=>toggle(id==='kSide',key));b.dataset.ref=key;host.append(b);}
      b.setAttribute('aria-pressed',key===selected);b.dataset.edge=key==='left'?face.left:key==='right'?face.right:'';
    }
  }
  let base=revision();
  function keepWork(){
    if(!dirty||form.hidden)return false;
    try{
      work.write({base,wall:wall.index,surface,side,vertical,type:type.value,edit:editing?.id,
        name:q('kName').value,pair:refIndices(),readings:[...readings],variants:[...variants],
        fields:fields.map(f=>({unit:fieldUnit(f),text:f.value,mm:inputMm(f)}))});
      q('kKeep').hidden=false;
      return true;
    }catch{
      workNote(say('Draft could not be saved. Check storage or other tabs.','ड्राफ़्ट सेव नहीं हुआ। खाली जगह और दूसरे टैब जाँचें।'));
      return false;
    }
  }
  q('kKeep').onclick=()=>{if(keepWork())dialog.close();};
  function refresh(){
    showSurface();
    const round=circular(type.value);
    draft=null;
    if(!form.hidden){
      Object.assign(form.dataset,{side,vertical,round,ref:face.ref});
      switches('kSide',[['left','From left'],['right','From right']],side);
      switches('kVertical',[['floor','From floor'],['top','From top']],vertical);
      q('kSideText').textContent=side==='left'?'Left corner to left edge':'Right corner to right edge';
      q('kVerticalText').textContent=vertical==='floor'?'Floor to bottom edge':heightReferences[face.ref]+' to top edge';
      q('kHeightField').hidden=q('kHeight').disabled=round;
      q('kWidthText').textContent=round?'Diameter':'Width';
      q('kHeightText').textContent=flat()?'Depth':'Height';
      if(flat()){
        q('kSideText').textContent=q('kVerticalText').textContent='Gap to near edge';
      }
      syncUnits();
      q('kCustom').hidden=!['other','appliance','plumbing'].includes(type.value);
      q('kHeading').textContent=(editing?'Edit ':'Add ')+pointCode({surface,type:type.value,id:editing?.id??nextId()});
      status.textContent='';correct.hidden=true;
      const label=!q('kCustom').hidden&&q('kName').value.trim()||pointTypes[type.value][0];
      const p={id:editing?.id??nextId(),type:type.value,label,gap:inputMm(q('kGap')),offset:inputMm(q('kOffset')),
        ...round?{diameter:width()}:{width:width(),height:height()}};
      const missing=fields.find(f=>!f.disabled&&!f.value.trim());
      if(flat()&&!available)status.textContent='Close the room and choose two non-parallel straight walls.';
      else if(flat()&&refIndices().includes(-1))status.textContent='Select both walls.';
      else if(flat()&&missing)status.textContent=missing===gaps[0]?'Enter the gap from wall A.':missing===gaps[1]?'Enter the gap from wall B.':
        missing===q('kHeight')?'Enter depth.':round?'Enter diameter.':'Enter width.';
      else if(missing)status.textContent='Enter '+(missing===q('kGap')?'side gap':missing===q('kOffset')?'vertical gap':missing===q('kWidth')?(round?'diameter':'width'):'height')+'.';
      else if(fields.some(f=>!f.disabled&&(!f.validity.valid||inputMm(f)<Number(f.dataset.minMm))))status.textContent='Check the size and gaps.';
      else try{
        if(flat()){
          const [first,second]=refIndices();
          draft=newPlanePoint({...p,surface,first,second},walls,details);
        }else{
          const candidate=bindPoint({...p,side,vertical},face);
          const box=pointBounds(candidate,face.wallLength,face.wallHeight);
          if(inWall().some(o=>o!==editing&&!pointIssue(o,face)&&o.type===candidate.type&&
            Object.entries(pointBounds(o,face.wallLength,face.wallHeight)).every(([k,v])=>Math.abs(v-box[k])<.001)))
            throw Error('This point already exists. Change the position.');
          draft=candidate;
        }
      }catch(e){
        status.textContent=e.message;
        const used=fields.filter(f=>!f.disabled);
        // Explicit correction is separate from converting a valid distance.
        correct.hidden=!(used.every(f=>fieldUnit(f)==='mm'||(['ft','ft-in'].includes(fieldUnit(f))&&bareNumber(f)))&&
          used.some(f=>['ft','ft-in'].includes(fieldUnit(f))&&Number(f.value)>=100)&&
          (flat()||p.gap+width()>face.wallLength||p.offset+height()>face.wallHeight));
        if(!correct.hidden)status.textContent='Check units. Some readings are in feet.';
      }
      q('kSave').hidden=!correct.hidden;
      q('kSave').disabled=!draft;
    }
    keepWork();
    q('k3d').hidden=!preview;
    q('k3d').disabled=!form.hidden&&!draft;
    q('k3d').onclick=()=>preview(flat()?surface:wall.index,points().filter(p=>!draft||p!==editing).concat(draft||[]));
    if(flat())return renderSurface();
    const shown=inWall().filter(p=>p!==editing||!draft);
    if(draft)shown.push(draft);
    drawPlan(q('kPlan'),walls,scene,face,shown,choose);
    drawElevation(q('kFront'),face,shown,fmt,p=>{if(p!==draft)edit(p);},draft);
    if(face.separateFront)q('kCaption').textContent+=' · '+say('Check manual view separately','अलग नक्शा भी देखें');
    const top=heightReferences[face.ref].toLowerCase()+(face.ref==='shed'?'':' / B.O.C.');
    q('kReadout').textContent=draft?pointSummary(draft,fmt):
      'W'+(wall.index+1)+' · '+fmt(wall.length)+' · Floor to '+top+' '+fmt(face.wallHeight);
    for(const s of face.shapes.filter(s=>s.opening)){
      const reading=s.kind==='Door'?' · Door height / Lintel '+fmt(s.height):
        ' × '+fmt(s.height)+(s.kind==='Window'?' · Floor to bottom / Sill '+fmt(s.bottom):'');
      q('kReadout').append(el('div',s.label+' · '+fmt(s.width)+reading));
    }
  }
  function start(p,copy=false){
    variants.clear();readings.clear();editing=copy?null:p;dirty=false;
    if(p)surface=p.surface||'wall';
    if(p?.surface)setPair(p.first,p.second,true);
    if(p&&walls[p.wall]&&!walls[p.wall].rise)loadWall(p.wall);
    correct.parentElement.before(status);form.hidden=false;side=p?.side||'left';vertical=p?.vertical||'floor';
    type.value=p?.type||initial.type||'switch';
    q('kName').value=p&&p.label!==pointTypes[p.type][0]?p.label:'';
    const values=[p?.gap,p?.offset,p?.diameter??p?.width,p?.height];
    fields.forEach((f,i)=>{
      const saved=p?.tapeUnits?.[i];
      setEntryUnit(f,Array.from(units.options).some(o=>o.value===saved)?saved:tapeUnit);
      put(f,values[i]??null);
    });
    dialog.dataset.view='front';
    renderList();refresh();
    dialog.querySelector('.k-tools').scrollTop=0;
    dialog.scrollTop=0;if(dialog.open)guide(q('kGap'));
  }
  function edit(p,copy){
    if(canDiscard())start(p,copy);
  }
  function renderList(){
    list.replaceChildren();
    if(!form.hidden)return;
    list.append(btn('+ Add point',()=>start(null),'primary'));
    if(points().length){
      const cad=btn('CAD drawings',()=>{openCad=true;dialog.close();});
      cad.id='kCad';list.append(cad);
    }
    const faces=new Map([[wall.index,face]]);
    if(!points().length)list.append(el('p','Choose a wall and add your first point.'));
    const errors=new Map(planeEntries(walls,details).map(entry=>[entry.point,entry.issue]));
    for(const p of [...inWall(),...points().filter(p=>!onSurface(p))]){
      if(!p.surface&&!faces.has(p.wall))faces.set(p.wall,wallFace(walls,p.wall,objects,details));
      const row=el('article'),error=p.surface?errors.get(p):pointIssue(p,faces.get(p.wall));
      row.append(el('strong',pointLocation(p)+' · '+pointCode(p)+' · '+p.label),el('div',pointSummary(p,fmt).split(' · ').slice(2).join(' · ')));
      if(error)row.append(el('p',error,'k-warning'));
      row.append(btn('Edit',()=>edit(p)),btn('Duplicate',()=>edit(p,true)),btn('Delete',()=>{
        if(confirm('Delete '+pointCode(p)+' from '+pointLocation(p)+'?'))commit(points().filter(o=>o!==p),'Point deleted');
      },'k-delete'));
      if(photo&&!error)row.append(btn('Photo & measurements',()=>photo(p)));
      list.append(row);
    }
  }
  function closeForm(){
    dirty=false;editing=null;form.hidden=true;list.before(status);guide(null);status.textContent='';renderList();refresh();dialog.querySelector('.k-tools').scrollTop=0;
  }
  function commit(next,message){
    try{
      details=save(next);forget();base=revision();wallLabels();dialog.querySelector('.k-views > small')?.remove();
      closeForm();status.textContent=message;
      dialog.scrollTop=0;
    }catch(e){status.textContent=e.message;}
  }
  form.addEventListener('focusin',e=>{
    if(fields.includes(e.target))dialog.dataset.view='front';
  });
  form.oninput=e=>{
    if(e.target===units||references.includes(e.target))return;
    // A replacement tape reading invalidates any earlier reading on this axis.
    if(e.target===q('kGap')){readings.delete('left');readings.delete('right');}
    if(e.target===q('kOffset')){readings.delete('floor');readings.delete('top');}
    dirty=true;refresh();
  };
  type.onchange=()=>{
    // The near edge still belongs to the same wall, even when changing symbol.
    dirty=true;refresh();guide(q('kGap'));
  };
  form.onsubmit=e=>{
    e.preventDefault();refresh();if(!draft)return;
    draft={...draft,tapeUnits:fields.map(fieldUnit),uid:editing?.uid||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('')};
    commit(editing?points().map(p=>p===editing?draft:p):[...points(),draft],pointCode(draft)+' saved · '+pointLocation(draft));
  };
  q('kCancel').onclick=()=>{if(canDiscard())closeForm();};
  setPair(wall.index);
  loadWall(wall.index);
  function resume(saved){
    const old=saved.edit==null?null:points().find(p=>p.id===saved.edit);
    if(saved.edit!=null&&!old||!straight.some(w=>w.index===saved.wall)||
       !Object.hasOwn(pointTypes,saved.type)||!['wall','floor','ceiling'].includes(saved.surface)||
       !Array.isArray(saved.fields)||saved.fields.length!==4)return false;
    start(old);
    loadWall(saved.wall);surface=saved.surface;side=saved.side;vertical=saved.vertical;
    type.value=saved.type;q('kName').value=saved.name;
    setPair(...saved.pair,true);
    for(const [k,v] of saved.readings)readings.set(k,v);
    for(const [k,v] of saved.variants)variants.set(k,v);
    fields.forEach((f,i)=>restoreField(f,saved.fields[i]));
    dirty=true;refresh();
    workNote(say('Draft restored. Check the edges before saving.','अधूरा नाप वापस मिला। सेव करने से पहले किनारे मिलाएँ।'));
    return true;
  }
  let recovered=false;
  try{
    const pending=work.read();
    if(pending&&pending.base===base)recovered=resume(pending);
    else if(!pending){
      if(existing||initial.type||!points().length)start(existing);else closeForm();
      recovered=true;
    }
  }catch{/* Retain unreadable work until the user chooses to remove it. */}
  if(!recovered)showStale();
  function showStale(){
    const list=q('kList');
    q('kForm').hidden=true;list.replaceChildren();
    workNote(say('Room changed. Check the old readings before continuing.','कमरा बदल गया है। पुराने नाप मिलाकर आगे बढ़ें।'));
    let pending;
    try{pending=work.read();}catch{}
    if(Array.isArray(pending?.fields)){
      const location=pending.surface==='wall'?'W'+(pending.wall+1)+' · '+
        (pending.side==='right'?say('From right','दाएँ से'):say('From left','बाएँ से'))+' · '+
        (pending.vertical==='top'?say('From top','ऊपर से'):say('From floor','फ़र्श से')):
        pending.surface+' · '+(pending.pair||[]).map(n=>'W'+(n+1)).join(' / ');
      list.append(el('strong',pointTypes[pending.type]?.[0]||''),el('p',location));
      const labels=[say('Side gap','किनारे का गैप'),say('Vertical gap','ऊपर या नीचे का गैप'),
        circular(pending.type)?say('Diameter','व्यास'):say('Width','चौड़ाई'),say('Height','ऊँचाई')];
      for(const [i,r] of pending.fields.slice(0,circular(pending.type)?3:4).entries())
        list.append(el('p',labels[i]+' · '+(r?.text?r.text+' '+r.unit:'—')));
    }
    list.append(btn('Discard draft',()=>{
      if(confirm(say('Discard unsaved point measurements?','अधूरे नाप हटाएँ?'))&&forget())dialog.close();
    },'k-delete'));
    dialog.querySelector('.k-views').hidden=true;
    dirty=false;
  }
  dialog.showModal();if(!form.hidden)guide(q('kGap'));
}
