import {ductLevel,commonDuctPlane} from './guides.js';
import {arcExtrema,radiusFromRise,riseFromRadius,rectangleWalls} from './curves.js';
import {obstacleClearances,repeatFeature,outlineBounds,outlineKinds,checkDistance,referenceText, checkStraightBoundary, closingWall, clearanceMm, wallsFor, geometry, rectangularInput, distance, origin, gapTypes, addFeature, exportDxf, catalogue, featureName, levels, sizeText, verticalFields, roundKinds, pipeKinds, footprint, along} from './model.js';
import {reviewRoom, roomDetails, roomFile, openRoomFile} from './handoff.js';
import {decodeDraft, readRooms} from './survey-storage.js';
// A private installation can mount the planner at a same-origin URL.
const plannerPath = document.documentElement.dataset.plannerRoot;
const plannerRoot = plannerPath ? new URL(plannerPath, document.baseURI) : null;
if (plannerRoot?.origin === location.origin) document.getElementById('layout').hidden = false;

const $=id=>document.getElementById(id);
const board=$('board'), sheet=$('sheet');
const firstKey='sunrooof-field-v1', roomsKey='sunrooof-survey-rooms-v1';
let rooms=[{key:firstKey,name:'Room 1'}],key=firstKey;
let actions=[], saveProblem='', activeForm, drag, preview, pickAnchor;
let zoom=1, pan={x:0,y:0}, panStart, history=[];
let savedRaw=null, roomReadable=false, unsaved=false;
try {
  const index=readRooms(localStorage.getItem(roomsKey), firstKey);
  rooms=index.rooms;key=index.current;
  savedRaw=localStorage.getItem(key);
  ({actions,history}=decodeDraft(savedRaw));
  roomReadable=true;
} catch {
  saveProblem='Saved survey could not be read. Keep the original data and use a new room.';
}
const steps=()=>actions.filter(a=>a.type==='wall');
const features=()=>actions.filter(a=>a.type==='feature');
let pickingRun=null;
let sizes=null, tool=null, placement=null, move=null, lastValid=null;
const getScene=()=>geometry(steps(),features(),roomDetails(actions).slab);
function displayedScene(){
  if(!placement || !lastValid)return getScene();
  const objects=features().filter(f=>f!==placement.original);
  return geometry(steps(),[...objects,lastValid],roomDetails(actions).slab);
}
const svg=(name,attrs,text)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  if(text!=null) el.textContent=text;
  board.append(el);
  return el;
};
function draw(){
  const {walls,paths,notes}=displayedScene();
  board.replaceChildren();
  const end=walls.at(-1)?.end||origin;
  const points=[origin,...walls.flatMap(arcExtrema),...paths.flatMap(p=>p.points.concat(p.extrema||[])),...notes.map(n=>n.p)];
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const extent=Math.max(2000,Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  const pad=extent*.20, fs=extent*.030;
  const width=(Math.max(...xs)-Math.min(...xs)+2*pad)/zoom;
  const height=(Math.max(...ys)-Math.min(...ys)+2*pad)/zoom;
  if(!move)board.setAttribute('viewBox',walls.length?[(Math.min(...xs)+Math.max(...xs)-width)/2+pan.x,(Math.min(...ys)+Math.max(...ys)-height)/2+pan.y,width,height].join(' '):'-1500 -1500 3000 3000');
  for (const p of paths){
    const [a,b]=p.points;
    let path='M '+a.x+' '+a.y;
    if(p.bulges){
      for(let i=0;i<p.points.length;i++){
        const a=p.points[i], b=p.points[(i+1)%p.points.length], bulge=p.bulges[i];
        if(bulge){
          const r=distance(a,b)*(1+bulge**2)/(4*Math.abs(bulge));
          path+=' A '+r+' '+r+' 0 0 '+(bulge<0?1:0)+' '+b.x+' '+b.y;
        }else path+=' L '+b.x+' '+b.y;
      }
      path+=' Z';
    }else if(p.bulge){
      const r=distance(a,b)*(1+p.bulge**2)/(4*Math.abs(p.bulge));
      path+=' A '+r+' '+r+' 0 0 '+(p.bulge<0?1:0)+' '+b.x+' '+b.y;
    }else path+=p.points.slice(1).map(q=>' L '+q.x+' '+q.y).join('')+(p.closed?' Z':'');
    const colour=({Structure:'#735031',Services:'#176c80',Ceiling:'#725685'})[catalogue[p.layer]?.group]||'#283e46';
    const style={...(p.feature?{'data-object':p.feature===lastValid?'draft':features().indexOf(p.feature)}:{}),fill:p.closed?colour:'none','fill-opacity':.16,stroke:colour,'stroke-width':p.closed?2:3,'vector-effect':'non-scaling-stroke'};
    if(p.center)svg('circle',{cx:p.center.x,cy:p.center.y,r:p.feature?.pointOnly?5/(board.getScreenCTM()?.a||1):p.radius,...style});
    else svg('path',{d:path,...style});
  }
  const scale = board.getScreenCTM()?.a || 1;
  const labelSize = Math.max(fs, 11 / scale);
  const labelBoxes = [];
  for(const n of notes){
    const ref=n.feature===lastValid?'draft':features().indexOf(n.feature);
    const target=n.feature?{'data-object':ref}:{};
    if(n.feature && gapTypes.has(n.feature.kind)){
      const f=n.feature,w=walls[f.wall],a=along(w,f.run),b=along(w,f.run+f.span);
      svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'transparent','stroke-linecap':'round','stroke-width':20,'vector-effect':'non-scaling-stroke',...target});
      for(const pt of [a,b])svg('circle',{cx:pt.x,cy:pt.y,r:fs*.17,fill:'#18746a',...target});
    }
    if(placement || pickingRun)continue;
    const label=n.feature?featureName(n.feature)+' · '+sizeText(n.feature):n.text;
    const primaryLabel=svg('text',{...target,x:n.p.x,y:n.p.y-labelSize*.25,'font-size':labelSize,'text-anchor':'middle',fill:'#243e46',stroke:'white','stroke-width':fs*.16,'paint-order':'stroke'},label);
    const labels=[primaryLabel];
    if(!placement && n.feature && (n.feature.drop!=null || n.feature.underside!=null)) labels.push(svg('text',{...target,x:n.p.x,y:n.p.y+labelSize*.86,'font-size':labelSize*.78,'text-anchor':'middle',fill:'#344f59',stroke:'white','stroke-width':fs*.14,'paint-order':'stroke'},(['Beam','Girder'].includes(n.feature.kind)&&n.feature.drop!=null?'↓ '+n.feature.drop+' mm below slab':n.feature.drop!=null?'↓ '+n.feature.drop+' mm below slab':'Underside '+n.feature.underside+' mm above floor')));
    const bounds=labels.map(label=>label.getBBox());
    let left=Math.min(...bounds.map(b=>b.x)), right=Math.max(...bounds.map(b=>b.x+b.width));
    const top=bounds[0].y, bottom=bounds.at(-1).y+bounds.at(-1).height;
    const view=board.getBoundingClientRect(), matrix=board.getScreenCTM();
    const xmin=(view.left-matrix.e+3)/scale,xmax=(view.right-matrix.e-3)/scale;
    const ymin=(view.top-matrix.f+4)/scale,ymax=(view.bottom-matrix.f-4)/scale;
    const dx=zoom===1?Math.min(Math.max(0,xmin-left),xmax-right):0;
    left+=dx;right+=dx;
    let dy=0;
    // Keep adjacent wall and opening measurements legible without moving the survey geometry.
    for(let lane=1;lane<=labelBoxes.length*2;lane++){
      const overlaps=labelBoxes.some(b=>left<b.right && right>b.left && top+dy<b.bottom && bottom+dy>b.top);
      if(!overlaps)break;
      dy=(lane%2?-1:1)*Math.ceil(lane/2)*(bottom-top+labelSize*.5);
    }
    if(zoom===1)dy=Math.max(ymin-top,Math.min(ymax-bottom,dy));
    for(const label of labels)if(dx||dy)label.setAttribute('transform','translate('+dx+' '+dy+')');
    labelBoxes.push({left,right,top:top+dy-labelSize*.14,bottom:bottom+dy+labelSize*.14});
  }
  const selected=pickingRun?.preview || (placement && lastValid);
  $('liveGaps').hidden=!selected;
  if(selected){
    const {profile,gaps}=obstacleClearances(walls,features(),selected,placement?.original);
    if(pickingRun?.preview)svg('polygon',{points:profile.points.map(p=>p.x+','+p.y).join(' '),fill:'#16756d','fill-opacity':.15,stroke:'#16756d','vector-effect':'non-scaling-stroke','pointer-events':'none'});
    const values=$('guideValues');values.replaceChildren();
    for(const g of gaps){
      const label=document.createElement('span');
      const value=Number.isFinite(g.mm)?Number(g.mm.toFixed(1))+' mm':'Open';
      label.textContent=g.side+' '+value;values.append(label);
      if(!g.end)continue;
      const attrs={'pointer-events':'none',stroke:'#16756d','vector-effect':'non-scaling-stroke'};
      svg('line',{...attrs,x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,'stroke-width':1.4,'stroke-dasharray':'5 3'});
      svg('circle',{cx:g.end.x,cy:g.end.y,r:2.3/scale,fill:'#16756d','pointer-events':'none'});
      if(g.mm*scale>58)svg('text',{x:(g.end.x+g.start.x)/2,y:(g.end.y+g.start.y)/2-5/scale,'text-anchor':'middle','font-size':12/scale,fill:'#14564c',stroke:'white','stroke-width':4/scale,'paint-order':'stroke','pointer-events':'none'},value);
    }
    $('guideLevel').textContent=selected.kind==='Duct'?ductLevel(selected,roomDetails(actions).slab):selected.drop!=null?'Underside · '+selected.drop+' mm below slab':'';
  }
  if(placement){
    const w=placement.w;
    svg('line',{x1:w.start.x,y1:w.start.y,x2:w.end.x,y2:w.end.y,stroke:'#18746a','stroke-dasharray':'3 6','stroke-opacity':.4,'stroke-width':1.5,'pointer-events':'none','vector-effect':'non-scaling-stroke'});
  }
  if(placement && !lastValid){const p=placement.anchor;svg('circle',{cx:p.x,cy:p.y,r:fs*.45,fill:'#da8835'});}
  if(preview && !placement) for(const u of preview.units) svg('rect',{x:preview.x+u.x,y:preview.y+u.y,width:u.w,height:u.h,'pointer-events':'none',fill:'#ecc575','fill-opacity':.65,stroke:'#926419','stroke-width':2,'vector-effect':'non-scaling-stroke'});
  if(walls.length)svg('circle',{cx:end.x,cy:end.y,r:fs*.45,fill:'#ad6636'});
  const gap=distance(end,origin);
  const canClose=walls.length>=2 && gap>1e-6 && walls.some(w=>Math.abs(w.start.x*w.end.y-w.start.y*w.end.x)>1e-6);
  $('closeRoom').hidden=!canClose||!!placement||!!tool;
  if(canClose && !placement && !tool){
    svg('circle',{cx:0,cy:0,r:Math.max(fs*.7,15/board.getScreenCTM().a),fill:'transparent','data-close':'1'});
    svg('circle',{cx:0,cy:0,r:fs*.65,fill:'white',stroke:'#18746a','stroke-width':2,'vector-effect':'non-scaling-stroke','data-close':'1'});
  }
  $('status').textContent=(walls.length?(gap<1e-6?'Boundary closed.':'Continue from the orange dot · '+Number(gap.toFixed(1))+' mm to start.'):'Enter site measurements in millimetres.')+' '+saveProblem;
  if(zoom>1)$('status').textContent='Drag to pan · Fit to resume drawing walls.';
  if(canClose && !placement && !tool)$('status').textContent='Continue drawing or join the first corner · closing wall '+Number(gap.toFixed(2))+' mm.';
  if(tool)$('status').textContent='Tap '+(gapTypes.has(tool)||tool==='Duct'?'a wall':'the plan')+' to place '+catalogue[tool].label.toLowerCase()+(sizes?.pointOnly?' · centre only':sizes?' · '+sizes.width+' mm':'')+'.';
  if(placement)$('status').textContent=lastValid?.pointOnly?'Distances from fixture centre · diameter unmeasured':lastValid?'Drag to move · W'+(placement.w.index+1)+' · '+Number(lastValid.run.toFixed(1))+' mm from start':'Enter the measured size below the plan.';
  $('box').hidden=walls.length>0;
  const referenceAvailable=walls.some(w=>!w.rise);
  $('outlineTool').disabled=!walls.length;
  $('separateFace').disabled=!referenceAvailable;
  $('more').disabled=!referenceAvailable;
  for(const button of $('primaryTools').querySelectorAll('[data-kind]:not([data-kind=Wall])'))button.disabled=!referenceAvailable;
  $('startHint').hidden=walls.length>0;
  document.body.classList.toggle('empty-plan',!walls.length);
  document.body.classList.toggle('closed-plan',walls.length>0 && gap<1e-6);

  for(const btn of document.querySelectorAll('#primaryTools [data-kind]')){const active=btn.dataset.kind===(placement?.kind||tool);btn.classList.toggle('current',active);btn.setAttribute('aria-pressed',String(active));}
  $('dxf').disabled=!walls.length||!!placement;
  $('layout').disabled=!!placement||!!pickingRun;
  $('print').disabled=!!placement;
  const details=roomDetails(actions);
  $('siteSummary').textContent=[details.site,details.slab!=null?'Floor to slab '+details.slab+' mm':''].filter(Boolean).join(' · ');
  $('handoff').disabled=!!placement||!!tool||!!pickingRun;
  $('roomDetails').disabled=!!placement||!!tool;
  $('counts').textContent=walls.length+' walls · '+features().length+' site object'+(features().length===1?'':'s');
  $('saved').textContent=saveProblem?'Check local save':actions.length?'Saved on device':'Local workspace';
  $('saved').title=saveProblem;
  $('saved').classList.toggle('save-error',!!saveProblem);
  if(pickingRun)$('status').textContent=pickingRun.start?'Tap the other end of the centreline.':'Tap the first end of the centreline.';
  if(saveProblem)$('status').textContent=saveProblem;
  $('primaryTools').querySelector('[data-kind=Wall]').disabled=walls.length>0 && gap<1e-6;
  $('undo').disabled=!history.length;
  $('minus').disabled=zoom<=1;
  $('plus').disabled=zoom>=4 || !walls.length;
  renderRegister(notes);
  $('repeatObject').hidden=!features().some(f=>f.kind!=='WallFace'&&!f.pointOnly&&!f.rotation&&!f.outline);
  $('checkCorners').disabled=walls.length<1||!!placement||!!tool;
  const checkRows=$('checkRows');checkRows.replaceChildren();
  for(const [index,check] of (details.checks||[]).entries()){
    const btn=document.createElement('button');btn.textContent=checkDistance(walls,check).text;
    btn.onclick=()=>cornerCheckForm(index);checkRows.append(btn);
  }
  const rows=$('wallRows');rows.replaceChildren();
  $('wallList').hidden=!walls.length;
  for(const w of walls){
    const btn=document.createElement('button');
    btn.textContent='W'+(w.index+1)+' · C'+(w.index+1)+' to C'+(w.index===walls.length-1 && gap<1e-6?1:w.index+2)+' · '+Number(w.length.toFixed(2))+' mm'+(w.rise?' chord · R '+Number(radiusFromRise(w.length,w.rise).toFixed(2))+' mm':'');
    btn.onclick=()=>wallForm(w.angle,steps()[w.index],w);rows.append(btn);
  }
}
function persist(){
  history=history.slice(-12);
  unsaved=true;
  try {
    if (!roomReadable) throw Error('Original survey could not be read.');
    if (localStorage.getItem(key)!==savedRaw) throw Error('Another tab changed this survey.');
    const raw=JSON.stringify({actions,history});
    localStorage.setItem(key,raw);
    savedRaw=raw; unsaved=false; saveProblem='';
  } catch(err) {
    saveProblem=err.message+' Keep this tab open and export your plan.';
  }
  preview=null;
  $('options').replaceChildren();
  draw();
}
window.addEventListener('beforeunload',e=>{if(unsaved){e.preventDefault();e.returnValue='';}});
function openForm(title,html,save){
  resetPlacement();draw();
  $('sheet').querySelector('[type=submit]').textContent='Save';
  $('title').textContent=title;
  $('fields').oninput=null;
  $('fields').innerHTML=html;
  $('error').textContent='';
  $('remove').hidden=true;
  activeForm=save;
  sheet.showModal();
  $('fields').querySelector('input,select')?.focus();
}
const number=(id,label,min=0,required=true)=>'<label>'+label+'<input id="'+id+'" type="number" step="any" min="'+min+'" inputmode="decimal" '+(required?'required':'')+'></label>';
const val=id=>$(id).valueAsNumber;
const signedInput=(id,label)=>'<label>'+label+'<input id="'+id+'" type="number" step="any"></label>';
function wallForm(angle=0,original,display=original){
  openForm(original?'Edit wall measurement':'Measure wall',number('mm','Length between endpoints (mm)',0.01)+'<label>Wall direction<select id="dir">'+[[0,'Right →'],[90,'Down ↓'],[180,'Left ←'],[270,'Up ↑'],['custom','Tilted · measured angle'],['xy','Tilted · horizontal and vertical offsets']].map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></label><div id="angleBox" hidden>'+number('deg','Degrees clockwise from right',-360,false)+'</div><div id="offsetBox" hidden>'+signedInput('offsetX','Horizontal offset (mm; right +, left −)')+signedInput('offsetY','Vertical offset (mm; down +, up −)')+'</div><label>Shape<select id="shape"><option>Straight</option><option>Curves right of travel</option><option>Curves left of travel</option></select></label><div id="riseBox" hidden><p class="hint">Measure straight between the two ends of the curve. At the middle of that line measure across to the curved face.</p><label>Curve measurement<select id="curveMethod"><option value="rise">Midpoint gap</option><option value="radius">Known inside radius</option></select></label>'+number('rise','Midpoint gap (mm)',0.01,false)+number('radius','Inside radius (mm)',0.01,false)+'<output id="curveReadout"></output></div>',()=>{
    const dir=$('dir').value;
    const xy=dir==='xy', curved=$('shape').selectedIndex!==0;
    const length=xy?Math.hypot(val('offsetX'),val('offsetY')):val('mm');
    const heading=xy?Math.atan2(val('offsetY'),val('offsetX'))*180/Math.PI:dir==='custom'?val('deg'):Number(dir);
    const byRadius=curved&&$('curveMethod').value==='radius';
    const rise=curved?(byRadius?riseFromRadius(length,val('radius')):val('rise')):0;
    if(curved && !(rise>0))throw Error('Enter the measured midpoint gap or radius.');
    const step={type:'wall',length,angle:(heading%360+360)%360,rise:$('shape').selectedIndex===2?-rise:rise};
    if(xy)Object.assign(step,{offsetX:val('offsetX'),offsetY:val('offsetY')});
    if($('approximate').checked)step.approximate=true;
    if(byRadius)Object.assign(step,{curveMethod:'radius',measuredRadius:val('radius')});
    if(original){
      const previous=steps();
      const isBox=previous.length===4 && previous.every(w=>w.rectangle===true);
      const resizeBox=isBox && step.angle===original.angle && step.rise===0;
      const opposite=(previous.indexOf(original)+2)%4;
      const replacements=new Map(previous.map((w,i)=>{
        if(w===original)return [w,{...step,rectangle:resizeBox}];
        if(resizeBox && i===opposite)return [w,{...w,length:step.length}];
        return [w,isBox && !resizeBox?{...w,rectangle:false}:w];
      }));
      const revised=wallsFor(previous.map(w=>replacements.get(w)));
      checkStraightBoundary(revised);
      const updated=features().map(f=>{
        const length=revised[f.wall].length;
        if(f.fitWall)return {...f,span:length};
        if(f.anchorEnd==='end')return {...f,run:length-f.span-f.anchorDistance};
        return f;
      });
      for(const f of updated)addFeature(revised,updated.filter(o=>o!==f),f);
      let featureIndex=0;
      actions=actions.map(a=>a.type==='wall'?replacements.get(a):a.type==='feature'?updated[featureIndex++]:a);
    } else {
      checkStraightBoundary(wallsFor([...steps(),step]));
      actions.push(step);
    }
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  if(original?.rectangle){
    const hint=document.createElement('p');
    hint.className='hint';
    hint.textContent='Changing this length also resizes the opposite side of the rectangle.';
    $('fields').prepend(hint);
  }
  const cardinal=Math.round(angle/90)*90;
  const snapped=!original || angle%90===0;
  $('dir').value=snapped?String((cardinal+360)%360):'custom';
  $('angleBox').hidden=snapped;
  $('deg').value=original?angle:'';
  if(original){
    $('mm').value=display.length;
    if(original.offsetX!=null){$('dir').value='xy';$('offsetX').value=original.offsetX;$('offsetY').value=original.offsetY;}
    if(original.curveMethod==='radius'){$('curveMethod').value='radius';$('radius').value=original.measuredRadius;}
    $('deg').value=angle;
    $('shape').selectedIndex=original.rise===0?0:original.rise>0?1:2;
    $('riseBox').hidden=!original.rise;
    if(original.rise)$('rise').value=Math.abs(original.rise);
  }
  const update=()=>{
    const dir=$('dir').value,curved=$('shape').selectedIndex!==0,byRadius=$('curveMethod').value==='radius';
    $('angleBox').hidden=dir!=='custom';$('deg').disabled=dir!=='custom';$('deg').required=dir==='custom';
    $('offsetBox').hidden=dir!=='xy';
    for(const id of ['offsetX','offsetY']){$(id).disabled=dir!=='xy';$(id).required=dir==='xy';}
    $('mm').disabled=dir==='xy';$('mm').closest('label').hidden=dir==='xy';
    $('riseBox').hidden=!curved;
    for(const [id,visible] of [['rise',curved&&!byRadius],['radius',curved&&byRadius]]){
      $(id).disabled=!visible;$(id).required=visible;$(id).closest('label').hidden=!visible;
    }
    const chord=dir==='xy'?Math.hypot(val('offsetX'),val('offsetY')):val('mm');
    let result='';
    if(curved && chord>0){
      if(byRadius && val('radius')>=chord/2)result='Calculated midpoint gap '+Number(riseFromRadius(chord,val('radius')).toFixed(2))+' mm';
      if(!byRadius && val('rise')>0 && val('rise')<=chord/2)result='Calculated radius '+Number(radiusFromRise(chord,val('rise')).toFixed(2))+' mm';
    }
    $('curveReadout').textContent=result;
  };
  $('fields').oninput=update;update();
}
function renderRooms(){
  $('rooms').replaceChildren(...rooms.map(r=>new Option(r.name,r.key,false,r.key===key)));
}
function switchRoom(next){
  if (unsaved) {
    persist();
    if (unsaved) throw Error(saveProblem);
  }
  const raw=localStorage.getItem(next);
  const draft=decodeDraft(raw);
  const index=readRooms(localStorage.getItem(roomsKey),firstKey);
  const nextRoom=rooms.find(r=>r.key===next);
  if (!index.rooms.some(r=>r.key===next)) index.rooms.push(nextRoom);
  localStorage.setItem(roomsKey,JSON.stringify({current:next,rooms:index.rooms}));
  rooms=index.rooms; savedRaw=raw; roomReadable=true;
  resetPlacement();
  actions=draft.actions;history=draft.history;key=next;saveProblem='';zoom=1;pan={x:0,y:0};preview=null;
  $('options').replaceChildren();renderRooms();draw();
}
$('rooms').onchange=()=>{try{switchRoom($('rooms').value);}catch(err){renderRooms();$('status').textContent='Room could not be opened. '+err.message;}};
$('newRoom').onclick=()=>{
  openForm('New room','<label>Room name<input id="roomName" maxlength="64" required placeholder="e.g. Reception"></label>',()=>{
    const name=$('roomName').value.trim();
    if(!name)throw Error('Enter a room name.');
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
    const next={key:'field-room-'+id,name};
    rooms.push(next);
    try{switchRoom(next.key);}catch(err){rooms.pop();throw err;}
  });
};
renderRooms();
const estimateField='<label class="inline-check"><input type="checkbox" id="approximate"> Approximate size or position</label>';
const toolIcons={Wall:'M3 17L17 3',Column:'M4 4h12v12H4z',Beam:'M2 8h16v4H2z',Duct:'M2 15V6h15v4H6v5z',Door:'M2 17V3a14 14 0 0 1 14 14',Pipe:'M3 15L15 3m-9 14L18 5',Window:'M2 7h16v6H2zM10 7v6',Grille:'M2 5h16v10H2zM5 8h10M5 12h10'};
const quickTools=['Wall','Column','Beam','Duct','Door','Window','Pipe','Grille'];
function makeTool(kind){
  const button=document.createElement('button');
  button.className='tool';
  button.dataset.kind=kind;
  button.dataset.group=catalogue[kind]?.group||'Boundary';
  const badge=document.createElement('b');
  if(toolIcons[kind])badge.innerHTML='<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="'+toolIcons[kind]+'"/></svg>';
  else badge.textContent='＋';
  badge.setAttribute('aria-hidden','true');
  button.append(badge,kind==='Wall'?'Wall':catalogue[kind].label);
  button.onclick=()=>{
    $('library').close();
    resetPlacement();
    if(kind==='Wall'){wallForm();return;}
    if(kind==='WallFace'){startFace();return;}
    if(!wallsFor(steps()).some(w=>!w.rise)){
      $('status').textContent='Draw one straight reference wall to position the '+catalogue[kind].label.toLowerCase()+'.';
      return;
    }
    prepareObject(kind);
  };
  return button;
}
function renderLibrary(){
  const list=$('catalog'),query=$('search').value.trim().toLowerCase();
  list.replaceChildren();
  const kinds=Object.keys(catalogue).filter(k=>(catalogue[k].label+' '+k+' '+catalogue[k].group).toLowerCase().includes(query));
  for(const group of new Set(kinds.map(k=>catalogue[k].group))){
    const h=document.createElement('h3');h.textContent=group;
    const palette=document.createElement('div');palette.className='palette';
    palette.append(...kinds.filter(k=>catalogue[k].group===group).map(makeTool));
    list.append(h,palette);
  }
  if(!kinds.length)list.textContent='No matching objects.';
}
function renderRegister(notes){
  const list=$('items');list.replaceChildren();
  if(!features().length){
    const msg=document.createElement('p');msg.className='empty';
    msg.textContent='Added openings, structure and services appear here.';list.append(msg);
  }
  for(const f of features()){
    const row=document.createElement('button');
    row.className='item';
    for(const value of [featureName(f),referenceText(f)+(notes.find(n=>n.feature===f)?.gapText||''),sizeText(f),levels(f,roomDetails(actions).slab)+(f.positionSource==='placed on plan'?' · position by tap':'')]){
      const el=document.createElement(row.childNodes.length?'span':'strong');el.textContent=value;row.append(el);
    }
    row.title='Edit '+featureName(f);
    row.onclick=()=>{resetPlacement();featureForm(f.kind,f);};list.append(row);
  }
}
$('repeatObject').onclick=()=>{
  const objects=features().filter(f=>f.kind!=='WallFace'&&!f.pointOnly&&!f.rotation&&!f.outline);
  openForm('Repeat measured object','<label>Copy dimensions and levels from<select id="repeatSource"></select></label>'+
    '<label>Place copies<select id="repeatAxis"><option value="along">Along the reference wall</option><option value="across">Farther from the reference wall</option></select></label>'+
    '<label>Clear gap to each next copy (mm)<input id="repeatGaps" required placeholder="e.g. 1060, 880, 1105"></label><p class="hint">Measure edge to edge in sequence. Each gap adds one copy. You can edit each copy afterwards.</p>',()=>{
    const source=objects[Number($('repeatSource').value)];
    const gaps=$('repeatGaps').value.split(',').map(s=>clearanceMm(s));
    const copies=repeatFeature(wallsFor(steps()),features(),source,gaps,$('repeatAxis').value==='across');
    actions.push(...copies);
  });
  objects.forEach((f,i)=>$('repeatSource').add(new Option(featureName(f)+' · W'+(f.wall+1)+' · '+f.run+' mm',String(i))));
  const update=()=>{
    const source=objects[Number($('repeatSource').value)];
    $('repeatAxis').options[1].disabled=gapTypes.has(source.kind);
    $('repeatAxis').value=source.fitWall?'across':'along';
  };
  $('repeatSource').onchange=update;update();
};
function featureForm(kind,original){
  if(original?.kind==='WallFace'){runForm({kind,wall:original.wall,width:0,vertical:{},verified:original.positionSource==='measured offsets',approximate:original.approximate},...original.ends,original);return;}
  if(original?.freeRun){editRun(original);return;}
  if(original?.outline){outlineForm(original);return;}
  const walls=wallsFor(steps()), gap=gapTypes.has(kind), circle=roundKinds.has(kind);
  const isRound=()=>circle || (kind==='Column' && $('columnShape')?.value==='round');
  const label=catalogue[kind].label, vertical=verticalFields(kind);
  const dims=vertical.map(([key,title])=>number(key,title+' (mm)',0,false)).join('');
  const across=pipeKinds.has(kind)||circle||original?.section==='round'?'Diameter (mm)':kind==='Column'?'Plan depth across wall (mm)':'Plan width (mm)';
  const references=walls.filter(w=>!w.rise).map(w=>'<option value="'+w.index+'">W'+(w.index+1)+' · '+Number(w.length.toFixed(2))+' mm</option>').join('');
  openForm((original?'Edit ':'Add ')+label.toLowerCase(),
    '<label>Object name<input id="name" maxlength="48" required></label>'+(kind==='Column'?'<label>Column shape<select id="columnShape"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>':'')+'<label>Reference wall<select id="ref">'+references+'</select></label><button type="button" id="pickAnchor">Pick reference on plan</button><svg id="locator" role="img" aria-label="Selected wall and object position"></svg><p id="formGuides" class="hint"></p><div id="refHint" class="hint"></div><div class="pair">'+
    number('run','Start offset (mm)')+(circle?'':number('span',gap?'Clear width (mm)':'Length along wall (mm)',.01))+'</div>'+
    (gap?'':'<div class="pair">'+number('gap','Gap to wall face (mm)')+number('width',across,.01,!circle)+'</div><label>Side when facing along wall<select id="side"><option value="1">Right of arrow</option><option value="-1">Left of arrow</option></select></label>'+(circle?'':'<details><summary>Angled placement</summary>'+number('rotation','Angle from wall toward selected side (°)',-180,false)+'</details>'))+
    '<h3>Vertical measurements</h3><p class="hint">Leave unmeasured values blank.</p><div class="pair">'+dims+'</div>',()=>{
      const f={type:'feature',kind,...(original?.section?{section:original.section}:{}),name:$('name').value.trim(),wall:Number($('ref').value),run:val('run'),span:isRound()?val('width'):val('span')};
      if(circle && !$('width').value){f.pointOnly=true;f.span=0;}
      if($('approximate').checked)f.approximate=true;
      if(!f.name)throw Error('Enter an object name.');
      if(!gap) Object.assign(f,{gap:val('gap'),width:f.pointOnly?0:val('width'),side:Number($('side').value)});
      if(original?.pointOnly && !f.pointOnly && original.wall===f.wall && f.run===original.run && f.gap===original.gap){
        f.run-=f.width/2;f.gap-=f.width/2;
      }
      if(kind==='Column')f.shape=$('columnShape').value;
      if($('rotation')?.value && !isRound())f.rotation=val('rotation');
      for(const [k] of vertical) f[k]=$(k).value?val(k):null;
      if(original?.drop!=null && !vertical.some(([k])=>k==='drop'))f.drop=original.drop;
      if(gap && original?.anchorEnd && original.wall===f.wall && original.run===f.run){
        f.anchorEnd=original.anchorEnd;
        f.anchorDistance=f.anchorEnd==='end'?walls[f.wall].length-f.span-f.run:f.run;
      }
      if(original)f.positionSource=original.positionSource;
      if(gap && original && f.wall===original.wall && f.run!==original.run)f.positionSource='measured offsets';
      if(original && f.wall!==original.wall)f.positionSource='placed on plan';
      if(original?.fitWall && f.run===0 && f.span===walls[f.wall].length && !f.rotation)f.fitWall=true;
      if((original?.clearanceMeasured && original.wall===f.wall) || $('verifiedPosition')?.checked || (!gap && original && f.gap!==original.gap))f.clearanceMeasured=true;
      if($('verifiedPosition')?.checked)f.positionSource=f.fitWall?'wall extent':'measured offsets';
      if(f.section==='round')f.depth=f.width;
      addFeature(walls,features().filter(o=>o!==original),f);
      if(original)actions[actions.indexOf(original)]=f;
      else actions.push(f);
    });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  let idx=1;
  while(features().some(f=>featureName(f)===label+' '+idx))idx++;
  $('name').value=original?featureName(original):label+' '+idx;
  if(original){
    if(kind==='Column')$('columnShape').value=original.shape||'rect';
    for(const k of ['run','span','width','side','gap','rotation',...vertical.map(([k])=>k)])if($(k)&&original[k]!=null)$(k).value=original[k];
    if(original.pointOnly)$('width').value='';
    $('ref').value=original.wall;
    $('remove').hidden=false;
    $('remove').onclick=()=>{history.push(structuredClone(actions));actions.splice(actions.indexOf(original),1);sheet.close();persist();};
  }
  const showReference=()=>{
    const w=walls[Number($('ref').value)];
    const direction=((w.angle%360)+360)%360;
    const arrow=({0:'→',90:'↓',180:'←',270:'↑'})[direction]||direction+'° clockwise';
    $('refHint').textContent='Measure from the start of W'+(w.index+1)+' in this direction '+arrow+'. Offsets locate the nearest edge.';
  };
  const drawLocator=()=>{
    showReference();
    const host=$('locator'), w=walls[Number($('ref').value)];
    host.replaceChildren();
    const line=(name,attrs,text)=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
      if(text)el.textContent=text;
      host.append(el);
    };
    const points=walls.flatMap(edge=>[edge.start,edge.end,along(edge,edge.length/2,edge.rise)]);
    const pointOnly=circle && !$('width').value;
    const width=gap||pointOnly?0:val('width');
    const f={kind,wall:w.index,shape:isRound()?'round':'rect',pointOnly,run:val('run'),gap:gap?0:val('gap'),span:isRound()?width:val('span'),side:gap?1:Number($('side').value),width,rotation:isRound()?0:valOrZero('rotation'),drop:$('drop')?.valueAsNumber,localSlab:$('localSlab')?.valueAsNumber};
    if(!Number.isFinite(f.localSlab))delete f.localSlab;
    if(original?.pointOnly && !pointOnly && f.wall===original.wall && f.run===original.run && f.gap===original.gap){
      f.run-=width/2;f.gap-=width/2;
    }
    const {profile,gaps}=obstacleClearances(walls,features(),f,original);
    const corners=profile.points;
    const located=corners.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
    if(located)points.push(...corners);
    const xx=points.map(p=>p.x),yy=points.map(p=>p.y);
    const dx=Math.max(...xx)-Math.min(...xx),dy=Math.max(...yy)-Math.min(...yy), pad=Math.max(dx,dy,100)*.16;
    host.setAttribute('viewBox',[Math.min(...xx)-pad,Math.min(...yy)-pad,dx+2*pad,dy+2*pad].join(' '));
    for(const edge of walls){
      const a=edge.start,b=edge.end;
      const radius=edge.rise?edge.length**2/(8*Math.abs(edge.rise))+Math.abs(edge.rise)/2:0;
      const cmd=radius?'A '+radius+' '+radius+' 0 0 '+(edge.rise<0?1:0):'L';
      line('path',{d:'M '+a.x+' '+a.y+' '+cmd+' '+b.x+' '+b.y,fill:'none',stroke:edge===w?'#166a70':'#b9c6c9','stroke-width':edge===w?4:2,'vector-effect':'non-scaling-stroke'});
    }
    line('circle',{cx:w.start.x,cy:w.start.y,r:pad*.22,fill:'#d37937'});
    $('formGuides').textContent=located?guideText(gaps,f):'';
    if(located){
      for(const g of gaps)if(g.end)line('line',{x1:g.start.x,y1:g.start.y,x2:g.end.x,y2:g.end.y,stroke:'#16756d','stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'});
      const style={fill:'#f2cf92',stroke:'#915c1d','stroke-width':3,'vector-effect':'non-scaling-stroke'};
      if(profile.center)line('circle',{cx:profile.center.x,cy:profile.center.y,r:pointOnly?pad*.14:profile.radius,...style});
      else line(gap?'polyline':'polygon',{points:corners.map(p=>p.x+','+p.y).join(' '),...style});
    }
  };
  function valOrZero(id){return $(id)?.valueAsNumber||0;}
  if(original && (original.positionSource!=='measured offsets'||original.fitWall)){
    const check=document.createElement('input');check.type='checkbox';check.id='verifiedPosition';
    check.style.width='auto';
    const label=document.createElement('label');label.append(check,' I measured these wall offsets on site.');
    $('fields').append(label);
  }
  if(original?.section==='round')$('depth').closest('label').hidden=true;
  function refreshLocator(){
    if(kind==='Column'){
      $('span').disabled=isRound();$('span').closest('label').hidden=isRound();
      $('width').closest('label').firstChild.textContent=isRound()?'Diameter (mm)':'Plan depth across wall (mm)';
      $('rotation').closest('details').hidden=isRound();
    }
    drawLocator();
  }
  $('pickAnchor').onclick=()=>{
    sheet.close();board.scrollIntoView({block:'center'});
    $('status').textContent='Tap near the object on the plan to select its reference wall. Escape cancels.';
    document.body.classList.add('picking');
    $('cancelPick').hidden=false;
    pickAnchor=pt=>{
      document.body.classList.remove('picking');
      $('cancelPick').hidden=true;
      if(pt){
        let best;
        for(const candidate of walls.filter(w=>!w.rise)){
          const t=candidate.angle*Math.PI/180,dx=pt.x-candidate.start.x,dy=pt.y-candidate.start.y;
          const run=dx*Math.cos(t)+dy*Math.sin(t),offset=-dx*Math.sin(t)+dy*Math.cos(t);
          const d=Math.hypot(run-Math.max(0,Math.min(run,candidate.length)),offset);
          if(!best||d<best.d)best={wall:candidate.index,offset,d};
        }
        $('ref').value=best.wall;
        if(!gap)$('side').value=best.offset<0?'-1':'1';
      }
      pickAnchor=null;draw();sheet.showModal();refreshLocator();$('run').focus();
    };
  };
  $('fields').oninput=refreshLocator;
  refreshLocator();
  $('run').focus();
}
$('form').onsubmit=e=>{
  e.preventDefault();const before=structuredClone(actions),previousRoom=key;
  try{const prepared=activeForm()===false;if(prepared){sheet.close();draw();board.scrollIntoView({block:'nearest'});return;}if(previousRoom===key)history.push(before);sheet.close();persist();}catch(err){$('error').textContent=err.message;}
};
$('cancel').onclick=()=>sheet.close();
$('undo').onclick=()=>{resetPlacement();if(history.length){actions=history.pop();persist();}};
$('boundaryTools').prepend(makeTool('Wall'));
$('objectTools').append(...quickTools.filter(k=>k!=='Wall').map(makeTool));
$('more').onclick=()=>{$('search').value='';renderLibrary();$('library').showModal();};
$('search').oninput=renderLibrary;
$('libraryClose').onclick=()=>$('library').close();
let registerWasOpen, printView;
window.addEventListener('beforeprint',()=>{if(printView)return;printView={zoom,pan};zoom=1;pan={x:0,y:0};draw();$('printReview').textContent=reviewLines().join('\n');registerWasOpen=$('register').open;$('register').open=true;});
window.addEventListener('afterprint',()=>{if(!printView)return;({zoom,pan}=printView);printView=null;draw();$('register').open=registerWasOpen;});
$('print').onclick=()=>window.print();
$('plus').onclick=()=>{zoom=Math.min(4,zoom*1.5);draw();};
$('minus').onclick=()=>{zoom=Math.max(1,zoom/1.5);if(zoom===1)pan={x:0,y:0};draw();};
$('fit').onclick=()=>{zoom=1;pan={x:0,y:0};draw();};
$('cancelPick').onclick=()=>{if(pickingRun){resetPlacement();draw();}else pickAnchor?.(null);};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pickAnchor)pickAnchor(null);});
function setFocusMode(expanded){
  document.body.classList.toggle('focus-mode',expanded);
  for(const region of document.querySelectorAll('.topbar,.heading,.registers,#options'))region.inert=expanded;
  const button=$('focusPlan');
  button.setAttribute('aria-pressed',String(expanded));
  button.title=expanded?'Return to survey':'Expand drawing workspace';
  button.setAttribute('aria-label',button.title);
  button.textContent=expanded?'↙':'⛶';
  if(!expanded)button.focus({preventScroll:true});
}
$('focusPlan').onclick=()=>setFocusMode(!document.body.classList.contains('focus-mode'));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && !document.querySelector('dialog[open]') && document.body.classList.contains('focus-mode'))setFocusMode(false);
});
function resetPlacement(){
  sizes=null;tool=null;placement=null;lastValid=null;move=null;pickingRun=null;if(!pickAnchor)$('cancelPick').hidden=true;
  $('place').hidden=true;
}
$('box').onclick=()=>{
  const corners=['Top left','Top right','Bottom right','Bottom left'];
  const fields=corners.map((label,i)=>number('corner'+i,label+' radius (mm)',0,false)).join('');
  openForm('Rectangular room',number('boxWidth','Overall inside width (mm)',.01)+number('boxLength','Overall inside length (mm)',.01)+
    '<details><summary>Rounded corners</summary><p class="hint">For a quarter-round, extend the two straight faces to their imaginary corner. Measure from that corner to where the curve starts. The setback on each face equals the radius. Leave sharp corners blank.</p>'+fields+'</details>',()=>{
    const radii=corners.map((_,i)=>$('corner'+i).value?val('corner'+i):0);
    const boundary=rectangleWalls(val('boxWidth'),val('boxLength'),radii);
    checkStraightBoundary(wallsFor(boundary));
    actions.push(...boundary);
  });
};
function closeBoundary(){
  if($('closeRoom').hidden)return;
  const closing=closingWall(wallsFor(steps()).at(-1).end);
  try { checkStraightBoundary(wallsFor([...steps(),closing])); }
  catch(err){$('status').textContent=err.message;return;}
  history.push(structuredClone(actions));
  actions.push(closing);
  persist();
}
$('closeRoom').onclick=closeBoundary;
function guideText(gaps,f){
  const text=gaps.map(g=>g.side+' '+(g.mm==null?'Open':Number(g.mm.toFixed(1))+' mm')).join(' · ');
  return [f.pointOnly?'From centre':'',text,ductLevel(f,roomDetails(actions).slab)].filter(Boolean).join(' / ');
}
function formClearances(f,original){
  const {gaps}=obstacleClearances(wallsFor(steps()),features(),f,original);
  $('formGuides').textContent=guideText(gaps,f);
}
function outlineForm(original){
  const walls=wallsFor(steps());
  const kinds=outlineKinds.map(k=>'<option value="'+k+'">'+catalogue[k].label+'</option>').join('');
  const refs=walls.map(w=>'<option value="'+w.index+'">W'+(w.index+1)+(w.rise?' chord':'')+'</option>').join('');
  openForm('Measured outline','<label>Site object<select id="outlineKind">'+kinds+'</select></label><label>Name<input id="outlineName" maxlength="48"></label>'+
    '<label>Measure from start of<select id="outlineRef">'+refs+'</select></label><p class="hint">Enter corners in order around the outside. X runs along the reference wall. Y is positive to the right of travel. For a curved reference, use its straight chord.</p>'+
    '<label class="inline-check"><input type="checkbox" id="curveEdges"> Include curved edges</label><p hidden class="hint" id="edgeHint">At the midpoint between this corner and the next, enter the offset to the curved edge. Facing the next corner, right is positive and left is negative. Leave straight edges blank.</p><button type="button" id="outlineAdd">Add corner</button><div id="outlineRows"></div><div id="outlineLevels"></div>',()=>{
    const kind=$('outlineKind').value,points=[...$('outlineRows').children].map(row=>({
      x:row.querySelector('[data-axis=x]').valueAsNumber,y:row.querySelector('[data-axis=y]').valueAsNumber,...($('curveEdges').checked && row.querySelector('[data-axis=rise]').value?{rise:row.querySelector('[data-axis=rise]').valueAsNumber}:{})}));
    const f={type:'feature',kind,name:$('outlineName').value.trim(),outline:points,wall:Number($('outlineRef').value),
      ...outlineBounds(points),gap:0,side:1,positionSource:'measured offsets'};
    if($('approximate').checked)f.approximate=true;
    for(const [k] of verticalFields(kind))f[k]=$('out_'+k).value?val('out_'+k):null;
    addFeature(walls,features().filter(o=>o!==original),f);
    if(original)actions[actions.indexOf(original)]=f;else actions.push(f);
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);$('approximate').checked=!!original?.approximate;
  const addPoint=p=>{
    const row=document.createElement('div');row.className='outline-row';
    for(const axis of ['x','y','rise']){
      const label=document.createElement('label');label.textContent=axis==='rise'?'Midpoint offset (mm)':axis.toUpperCase()+' (mm)';
      if(axis==='rise')label.hidden=!$('curveEdges').checked;
      const input=document.createElement('input');input.type='number';input.step='any';input.required=axis!=='rise';input.dataset.axis=axis;
      if(p?.[axis]!=null)input.value=p[axis];label.append(input);row.append(label);
    }
    const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>row.remove();
    row.append(remove);$('outlineRows').append(row);
  };
  $('curveEdges').checked=!!original?.outline?.some(p=>p.rise);
  $('edgeHint').hidden=!$('curveEdges').checked;
  $('curveEdges').onchange=()=>{
    $('edgeHint').hidden=!$('curveEdges').checked;
    for(const el of $('outlineRows').querySelectorAll('[data-axis=rise]'))el.parentElement.hidden=!$('curveEdges').checked;
  };
  for(const p of original?.outline||[null,null,null])addPoint(p);
  $('outlineAdd').onclick=()=>addPoint(null);
  $('outlineKind').value=original?.kind||'Duct';$('outlineRef').value=original?.wall??0;$('outlineName').value=original?.name||'';
  const setLevels=()=>{
    const kind=$('outlineKind').value;
    $('outlineLevels').innerHTML=verticalFields(kind).map(([k,l])=>number('out_'+k,l+' (mm)',0,false)).join('');
    if(original && kind===original.kind)for(const [k] of verticalFields(kind))$('out_'+k).value=original[k]??'';
  };
  setLevels();$('outlineKind').onchange=setLevels;
  $('fields').insertAdjacentHTML('beforeend','<p class="hint" id="formGuides"></p>');
  const refresh=()=>{
    const outline=[...$('outlineRows').children].map(row=>{
      const read=axis=>row.querySelector('[data-axis='+axis+']').valueAsNumber;
      return {x:read('x'),y:read('y'),rise:$('curveEdges').checked?read('rise')||0:0};
    });
    try{outlineBounds(outline);formClearances({wall:Number($('outlineRef').value),outline,kind:$('outlineKind').value,
      drop:$('out_drop')?.valueAsNumber,localSlab:$('out_localSlab')?.value?val('out_localSlab'):null});}
    catch{$('formGuides').textContent='';}
  };
  $('fields').oninput=refresh;
  $('outlineRows').onclick=refresh;$('outlineAdd').onclick=()=>{addPoint(null);refresh();};refresh();
  if(original){$('remove').hidden=false;$('remove').onclick=()=>{history.push(structuredClone(actions));actions.splice(actions.indexOf(original),1);sheet.close();persist();};}
}
$('outlineTool').onclick=()=>outlineForm();
function startFace(){
  resetPlacement();
  pickingRun={kind:'WallFace',width:0,vertical:{}};
  $('cancelPick').hidden=false;draw();
}
$('separateFace').onclick=startFace;
const runKinds=new Set(['Duct','Beam','Girder','Pipe','ACPipe','FirePipe','WaterPipe','PlumbingPipe','Conduit','CableTray','Grille','Channel','SlidingTrack','Partition']);
function prepareObject(kind){
  const opening=gapTypes.has(kind), linear=runKinds.has(kind), pointShape=roundKinds.has(kind);
  const widthLabel=opening?'Opening width (mm)':pipeKinds.has(kind)||pointShape?'Diameter (mm)':'Width (mm)';
  const column=kind==='Column', duct=kind==='Duct';
  const shape=column||duct?'<label>Shape<select id="newShape"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>':'';
  const run=linear?'<label>Length<select id="newMode"><option value="full">Full wall</option><option value="custom">Measured run</option><option value="ends">Tap two ends</option></select></label>':'';
  const extra=opening?'':'<details><summary>Height &amp; drop</summary>'+verticalFields(kind).map(([k,l])=>number('new_'+k,l+' (mm)',0,false)).join('')+'</details>';
  openForm(catalogue[kind].label,shape+number('newWidth',pointShape?'Diameter, if measured (mm)':widthLabel,.01,!pointShape)+run+(!opening&&!pointShape?number('newSpan',column?'Other side (mm)':'Length (mm)',.01):'')+extra,()=>{
    const round=$('newShape')?.value==='round', mode=$('newMode')?.value;
    const pointOnly=pointShape && !$('newWidth').value;
    const width=pointOnly?0:val('newWidth');
    const span=opening||pointShape||(column&&round)?width:mode==='full'?null:val('newSpan');
    const vertical={};
    if(!opening)for(const [k] of verticalFields(kind))vertical[k]=$('new_'+k).value?val('new_'+k):null;
    if(duct&&round)vertical.depth=width;
    sizes={width,span,mode,round,vertical,pointOnly,approximate:$('approximate').checked};tool=kind;
    if(mode==='ends'){pickingRun={kind,width,vertical,round,approximate:sizes.approximate};tool=null;$('cancelPick').hidden=false;}
    return false;
  });
  $('fields').insertAdjacentHTML('beforeend',estimateField);
  const update=()=>{
    const round=$('newShape')?.value==='round';
    if($('newSpan')){
      const hide=(column&&round)||['full','ends'].includes($('newMode')?.value);
      $('newSpan').disabled=hide;$('newSpan').closest('label').hidden=hide;
    }
    $('newWidth').closest('label').firstChild.textContent=round?'Diameter (mm)':pointShape?'Diameter, if measured (mm)':widthLabel;
    if(duct)$('new_depth').closest('label').hidden=round;
  };
  $('fields').oninput=update;update();$('newWidth').focus();
  $('sheet').querySelector('[type=submit]').textContent='Place on plan';
}

function toOffsets(w,p){
  const {run,offset}=projectPoint(w,p);
  return {x:run,y:offset};
}
function runFeature(r,a,b){
  const length=Math.hypot(b.y-a.y,b.x-a.x);
  if(r.kind==='WallFace'){
    if(!(length>0))throw Error('Choose two distinct endpoints.');
    return {type:'feature',kind:r.kind,wall:r.wall,ends:[a,b],span:length,positionSource:r.verified?'measured offsets':'placed on plan',approximate:!!r.approximate};
  }
  if(!(length>0&&r.width>0))throw Error('Enter two different endpoints and a positive width.');
  const nx=-(b.y-a.y)*r.width/(2*length),ny=(b.x-a.x)*r.width/(2*length);
  const outline=[[a,1],[b,1],[b,-1],[a,-1]].map(([p,sign])=>({x:p.x+sign*nx,y:p.y+sign*ny}));
  const f={type:'feature',kind:r.kind,wall:r.wall,freeRun:true,outline,...outlineBounds(outline),side:1,gap:0,
    positionSource:r.verified?'measured offsets':'placed on plan',...r.vertical};
  if(r.approximate)f.approximate=true;
  if(r.round && r.kind==='Duct'){f.section='round';f.depth=r.width;}
  return f;
}
function editRun(f){
  const [a,b,c,d]=f.outline;
  const mid=(p,q)=>({x:(p.x+q.x)/2,y:(p.y+q.y)/2});
  runForm({kind:f.kind,width:distance(a,d),wall:f.wall,round:f.section==='round',approximate:f.approximate,
    verified:f.positionSource==='measured offsets',vertical:f},mid(a,d),mid(b,c),f);
}
function runForm(r,a,b,original){
  const fields=verticalFields(r.kind);
  openForm(catalogue[r.kind].label+' · two ends','<p class="hint">Centreline offsets from W'+(r.wall+1)+' start. X follows the wall. Y runs to its right.</p><div class="pair">'+['Start X','Start Y','End X','End Y'].map((label,i)=>signedInput('end'+i,label+' (mm)')).join('')+'</div>'+(r.kind==='WallFace'?'':number('runWidth',r.round||pipeKinds.has(r.kind)?'Diameter (mm)':'Width (mm)',.01))+'<div class="pair">'+fields.map(([k,l])=>number('run_'+k,l+' (mm)',0,false)).join('')+'</div><label class="inline-check"><input type="checkbox" id="confirmEnds"> Both endpoints measured</label>'+estimateField,()=>{
    const coords=[0,1,2,3].map(i=>val('end'+i));if(!coords.every(Number.isFinite))throw Error('Enter both endpoint offsets.');
    const vertical=Object.fromEntries(fields.map(([k])=>[k,$('run_'+k).value?val('run_'+k):null]));
    const f=runFeature({...r,width:$('runWidth')?val('runWidth'):0,vertical,verified:$('confirmEnds').checked,approximate:$('approximate').checked},{x:coords[0],y:coords[1]},{x:coords[2],y:coords[3]});
    if(original?.name)f.name=original.name;
    addFeature(wallsFor(steps()),features().filter(x=>x!==original),f);
    if(original)actions[actions.indexOf(original)]=f;else actions.push(f);
  });
  [a.x,a.y,b.x,b.y].forEach((v,i)=>$('end'+i).value=Number(v.toFixed(4)));
  if($('runWidth'))$('runWidth').value=Number(r.width.toFixed(4));$('confirmEnds').checked=!!r.verified;$('approximate').checked=!!r.approximate;
  for(const [k] of fields)$('run_'+k).value=r.vertical[k]??'';
  if(r.round && r.kind==='Duct')$('run_depth').closest('label').hidden=true;
  $('fields').insertAdjacentHTML('beforeend','<p class="hint" id="formGuides"></p>');
  const refresh=()=>{
    const start={x:val('end0'),y:val('end1')},end={x:val('end2'),y:val('end3')};
    const width=$('runWidth')?val('runWidth'):0;
    try{formClearances(runFeature({...r,width,vertical:{drop:$('run_drop')?.valueAsNumber,localSlab:$('run_localSlab')?.value?val('run_localSlab'):null}},start,end),original);}
    catch{$('formGuides').textContent='';}
  };
  $('fields').oninput=refresh;refresh();
  if(original){$('remove').hidden=false;$('remove').onclick=()=>{history.push(structuredClone(actions));actions.splice(actions.indexOf(original),1);sheet.close();persist();};}
}

function projectPoint(w,pt){
  const t=w.angle*Math.PI/180, dx=pt.x-w.start.x,dy=pt.y-w.start.y;
  return {run:dx*Math.cos(t)+dy*Math.sin(t),offset:-dx*Math.sin(t)+dy*Math.cos(t)};
}
function nearestWall(pt){
  let best,score=Infinity;
  for(const w of wallsFor(steps()).filter(w=>!w.rise)){
    const {run,offset}=projectPoint(w,pt);
    const dist=Math.hypot(offset,run-Math.max(0,Math.min(run,w.length)));
    if(dist<score){score=dist;best=w;}
  }
  return best;
}
function insideSide(w,pt){
  const {offset}=projectPoint(w,pt);
  if(Math.abs(offset)>24/board.getScreenCTM().a)return Math.sign(offset);
  const walls=wallsFor(steps());
  const area=walls.reduce((sum,e)=>sum+e.start.x*e.end.y-e.start.y*e.end.x,0);
  return area<0?-1:1;
}
function startPlacement(kind,pt,original=null){
  const w=original?wallsFor(steps())[original.wall]:nearestWall(pt);
  if(!w)return;
  const gap=gapTypes.has(kind), round=roundKinds.has(kind)||original?.shape==='round'||(kind==='Column'&&sizes?.round);
  const wallRun=runKinds.has(kind);
  const center=original?(gap?along(w,original.run+original.span/2):footprint(w,original).reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0})):pt;
  placement={kind,w,original,anchor:center,side:original?.side||insideSide(w,pt),gap,round};
  tool=null;lastValid=null;
  $('placeTitle').textContent=original?featureName(original):catalogue[kind].label;
  const controls=[];
  if(wallRun)controls.push('<label>Run<select id="mode"><option value="full">Full wall</option><option value="custom">Custom length</option></select></label>');
  if(!round)controls.push(number('pSpan',gap?'Opening width (mm)':'Length (mm)',.01));
  if(kind==='Duct')controls.push('<label>Section<select id="ductSection"><option value="rect">Rectangular</option><option value="round">Round</option></select></label>');
  if(!gap)controls.push(number('pWidth',round||pipeKinds.has(kind)?'Diameter (mm)':'Width (mm)',.01,!roundKinds.has(kind)));
  if(!gap&&!round)controls.push('<label>Wall direction<select id="orient"><option value="wall">Along wall</option><option value="0">Horizontal</option><option value="90">Vertical</option></select></label>');
  if(gap)controls.push('<div class="gap-inputs"><label><span id="startLabel"></span><input id="nearGap" placeholder="mm or cm" autocomplete="off"></label><label><span id="endLabel"></span><input id="farGap" placeholder="mm or cm" autocomplete="off"></label></div>');
  controls.push('<details><summary>Measurements &amp; position</summary>'+verticalFields(kind).map(([k,l])=>number('p_'+k,l+' (mm)',0,false)).join('')+(gap?'<input id="pos" type="hidden">':number('pos','Start from wall corner (mm)',0,false))+(gap?'':number('clear','Gap to wall (mm)',0,false))+'</details>');
  $('placeFields').innerHTML=controls.join('');
  if($('mode'))$('mode').value=original && !(original.fitWall ?? (original.run===0&&Math.abs(original.span-w.length)<1e-6&&!original.rotation))?'custom':'full';
  if(!original && sizes){
    if($('mode'))$('mode').value=sizes.mode;
    if($('pSpan') && sizes.span!=null)$('pSpan').value=sizes.span;
    if($('pWidth'))$('pWidth').value=sizes.pointOnly?'':sizes.width;
    if($('ductSection'))$('ductSection').value=sizes.round?'round':'rect';
    for(const [k,v] of Object.entries(sizes.vertical))if(v!=null)$('p_'+k).value=v;
  }
  if(original){
    if($('ductSection'))$('ductSection').value=original.section||'rect';
    $('pos').value=original.run;
    if(gap && original.anchorEnd && Number.isFinite(original.anchorDistance)){
      placement.driver=original.anchorEnd==='end'?'farGap':'nearGap';
      $(placement.driver).value=original.anchorDistance+' mm';
    }
    if($('clear'))$('clear').value=original.gap;
    if($('pSpan'))$('pSpan').value=original.span;
    if($('pWidth'))$('pWidth').value=original.pointOnly?'':original.width;
    for(const [k] of verticalFields(kind))if(original[k]!=null)$('p_'+k).value=original[k];
    if($('orient') && original.rotation){
      $('orient').add(new Option('Current angle','existing'));$('orient').value='existing';
    }
  }
  $('place').hidden=false;
  refreshPlacement();
  const first=$('mode')?.value==='full' || round?$('pWidth'):$('pSpan');
  if(!sizes && !original)first?.focus({preventScroll:true});
}
function refreshPlacement(){
  if(!placement)return;
  const {kind,w,side,gap,round,anchor,original}=placement;
  const full=$('mode')?.value==='full';
  if($('pSpan')){$('pSpan').disabled=full;$('pSpan').closest('label').hidden=full;}
  if($('orient'))$('orient').closest('label').hidden=false;
  const roundDuct=$('ductSection')?.value==='round';
  if(kind==='Duct'){
    $('pWidth').closest('label').firstChild.textContent=roundDuct?'Diameter (mm)':'Width (mm)';
    $('p_depth').closest('label').hidden=roundDuct;
  }
  const pointOnly=roundKinds.has(kind)&&!$('pWidth').value;
  const width=pointOnly?0:$('pWidth')?val('pWidth'):0,span=full?w.length:round?width:val('pSpan');
  const angle=$('orient')?.value;
  const rotation=full||!angle||angle==='wall'?0:angle==='existing'?original.rotation:((((Number(angle)-w.angle)*side+540)%360)-180);
  const t=rotation*Math.PI/180,hit=projectPoint(w,anchor);
  let run=Math.round(hit.run-(span*Math.cos(t)-width*Math.sin(t))/2);
  let clear=Math.round(hit.offset*side-(span*Math.sin(t)+width*Math.cos(t))/2);
  run=Math.max(0,Math.min(run,rotation?w.length:w.length-span));
  clear=Math.max(0,clear);
  let offset=full?0:($('pos').value?Number($('pos').value):run);
  if(gap){
    const a=w.angle*Math.PI/180, horizontal=Math.abs(Math.cos(a))>=Math.abs(Math.sin(a));
    const forward=horizontal?Math.cos(a)>0:Math.sin(a)>0;
    const ends=horizontal?['Left','Right']:['Top','Bottom'];
    $('startLabel').textContent=ends[forward?0:1]+' gap';
    $('endLabel').textContent=ends[forward?1:0]+' gap';
    if(placement.driver){
      try{
        const typed=clearanceMm($(placement.driver).value);
        offset=placement.driver==='nearGap'?typed:w.length-span-typed;
      }catch(err){lastValid=null;$('placeError').textContent=err.message;$('place').querySelector('[type=submit]').disabled=true;draw();return;}
    }
    const show=n=>Number(n.toFixed(3))+' mm';
    if(placement.driver!=='nearGap')$('nearGap').value=show(offset);
    if(placement.driver!=='farGap')$('farGap').value=show(w.length-offset-span);
  }
  const f={...original,type:'feature',kind,wall:w.index,run:offset,span};
  if(kind==='Column'&&round)f.shape='round';
  if(!gap)Object.assign(f,{width,rotation,gap:$('clear').value?val('clear'):clear,side});
  if(pointOnly)f.pointOnly=true;else delete f.pointOnly;
  if(original?.pointOnly&&!pointOnly&&!placement.moved && !placement.startEntered && !placement.clearanceEntered){
    f.run=original.run-width/2;f.gap=original.gap-width/2;
  }
  if(sizes?.approximate)f.approximate=true;
  f.fitWall=full;
  if(full)f.clearanceMeasured=Boolean($('clear').value && (placement.clearanceEntered || (!placement.moved && original?.clearanceMeasured)));
  if(kind==='Duct')f.section=roundDuct?'round':'rect';
  const inheritedOffsets=original?.positionSource==='measured offsets' && !placement.moved && original.wall===w.index;
  const typedOffsets=placement.startEntered && $('pos').value!=='' && placement.clearanceEntered && $('clear')?.value!=='';
  f.positionSource=full?'wall extent':inheritedOffsets||typedOffsets?'measured offsets':'placed on plan';
  if(gap && placement.driver){
    f.positionSource='measured offsets';
    f.anchorEnd=placement.driver==='farGap'?'end':'start';
    f.anchorDistance=clearanceMm($(placement.driver).value);
  } else if(gap && !move && original?.anchorEnd && $('pos').value){
    if(original.anchorEnd==='end')f.run=w.length-span-original.anchorDistance;
  } else if(gap){
    delete f.anchorEnd;delete f.anchorDistance;
    f.positionSource=inheritedOffsets?'measured offsets':'placed on plan';
  }
  if(gap && !placement.driver && !original)f.positionSource='placed on plan';
  for(const [k] of verticalFields(kind))f[k]=$('p_'+k).value?val('p_'+k):null;
  $('pos').disabled=full;if($('clear'))$('clear').disabled=false;
  if(roundDuct)f.depth=width;
  try{
    lastValid=addFeature(wallsFor(steps()),features().filter(o=>o!==original),f);
    $('placeError').textContent='';
  }catch(err){
    lastValid=null;
    $('placeError').textContent=Number.isFinite(span)&&(gap||Number.isFinite(width))?err.message:'';
  }
  $('place').querySelector('[type=submit]').disabled=!lastValid;
  draw();
}
$('placeFields').oninput=e=>{
  if(e.target.id==='pos')placement.startEntered=true;
  if(e.target.id==='clear')placement.clearanceEntered=true;
  if(['nearGap','farGap'].includes(e.target.id))placement.driver=e.target.value.trim()?e.target.id:null;
  if($('mode')?.value==='full' && $('orient') && ['0','90'].includes($('orient').value)){
    const axis=Number($('orient').value);
    const candidates=wallsFor(steps()).filter(w=>!w.rise && ((w.angle%180)+180)%180===axis);
    if(candidates.length){
      const pt=placement.anchor;
      placement.w=candidates.sort((a,b)=>distance(along(a,Math.max(0,Math.min(a.length,projectPoint(a,pt).run))),pt)-distance(along(b,Math.max(0,Math.min(b.length,projectPoint(b,pt).run))),pt))[0];
      placement.side=insideSide(placement.w,pt);
    }else{
      $('mode').value='custom';
    }
  }
  refreshPlacement();
};
$('place').onsubmit=e=>{
  e.preventDefault();if(!lastValid)return;
  history.push(structuredClone(actions));
  if(placement.original)actions[actions.indexOf(placement.original)]=lastValid;
  else actions.push(lastValid);
  resetPlacement();persist();
};
$('stopPlace').onclick=()=>{resetPlacement();draw();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(tool||placement||pickingRun)){resetPlacement();draw();}});
function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse());}
board.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0)return;
  if(pickAnchor){pickAnchor(point(e));return;}
  const pt=point(e);
  if(pickingRun){
    const r=pickingRun;
    if(!r.start){r.start=pt;r.wall=nearestWall(pt).index;draw();return;}
    if(distance(r.start,pt)<1)return;
    const w=wallsFor(steps())[r.wall];
    runForm(r,toOffsets(w,r.start),toOffsets(w,pt));return;
  }
  if(tool){startPlacement(tool,pt);return;}
  if(!placement && e.target.closest('[data-close]')){closeBoundary();return;}
  const objectId=e.target.closest('[data-object]')?.dataset.object;
  if(!placement && objectId!=null){
    const f=features()[Number(objectId)];
    if(f?.outline||f?.kind==='WallFace'){featureForm(f.kind,f);return;}
    if(f)startPlacement(f.kind,pt,f);
  }
  if(placement){
    let anchor=placement.anchor;
    if(lastValid){
      if(placement.gap)anchor=along(placement.w,lastValid.run+lastValid.span/2);
      else{
        const corners=footprint(placement.w,lastValid);
        anchor={x:(corners[0].x+corners[2].x)/2,y:(corners[0].y+corners[2].y)/2};
      }
    }
    move={id:e.pointerId,from:pt,anchor,screenX:e.clientX,screenY:e.clientY};
    board.setPointerCapture(e.pointerId);return;
  }
  if(zoom>1){panStart={x:e.clientX,y:e.clientY,pan:{...pan},scale:board.getScreenCTM().a,id:e.pointerId};board.setPointerCapture(e.pointerId);return;}
  const end=wallsFor(steps()).at(-1)?.end;
  if(end && distance(end,origin)<1e-6)return;
  const a=point(e),start=end||origin;
  board.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,a,start,x:e.clientX,y:e.clientY,line:svg('line',{x1:start.x,y1:start.y,x2:start.x,y2:start.y,stroke:'#cf7936','stroke-width':3,'vector-effect':'non-scaling-stroke'})};
};
board.onpointermove=e=>{
  if(pickingRun?.start){
    const r=pickingRun,w=wallsFor(steps())[r.wall],end=point(e);
    r.preview=distance(r.start,end)>1?runFeature(r,toOffsets(w,r.start),toOffsets(w,end)):null;
    draw();return;
  }
  if(move?.id===e.pointerId && placement){
    const pt=point(e);if(Math.hypot(e.clientX-move.screenX,e.clientY-move.screenY)<3)return;
    placement.anchor={x:move.anchor.x+pt.x-move.from.x,y:move.anchor.y+pt.y-move.from.y};
    placement.driver=null;placement.moved=true;placement.clearanceEntered=false;placement.startEntered=false;
    $('pos').value='';if($('clear'))$('clear').value='';
    if(placement.gap){
      const w=nearestWall(pt);
      if(w.index!==placement.w.index){placement.w=w;placement.anchor=pt;move.anchor=pt;move.from=pt;}
    }
    if($('mode')?.value==='full'){
      const w=nearestWall(pt);
      if(Math.abs(projectPoint(w,pt).offset)*board.getScreenCTM().a<18)placement.w=w;
      placement.side=insideSide(placement.w,pt);
      if($('orient'))$('orient').value='wall';
    }
    refreshPlacement();return;
  }
  if(panStart?.id===e.pointerId){
    pan={x:panStart.pan.x-(e.clientX-panStart.x)/panStart.scale,y:panStart.pan.y-(e.clientY-panStart.y)/panStart.scale};draw();return;
  }
  if(drag?.id===e.pointerId){
    const b=point(e),dx=b.x-drag.a.x,dy=b.y-drag.a.y;
    const horizontal=Math.abs(dx)>=Math.abs(dy);
    drag.line.setAttribute('x2',drag.start.x+(horizontal?dx:0));
    drag.line.setAttribute('y2',drag.start.y+(horizontal?0:dy));
  }};
board.onpointercancel=()=>{move=null;panStart=null;drag?.line.remove();drag=null;};
board.onpointerup=e=>{
  if(move?.id===e.pointerId){move=null;return;}
  if(panStart?.id===e.pointerId){panStart=null;return;}
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  const endPoint=point(e);
  const translated={x:drag.start.x+endPoint.x-drag.a.x,y:drag.start.y+endPoint.y-drag.a.y};
  const minScreenDistance=Math.min(distance(endPoint,origin),distance(translated,origin))*board.getScreenCTM().a;
  drag.line.remove();drag=null;
  if(!$('closeRoom').hidden && minScreenDistance<18 && Math.hypot(dx,dy)>10){closeBoundary();return;}
  if(Math.hypot(dx,dy)>10)wallForm(Math.atan2(dy,dx)*180/Math.PI);
};
const currentName=()=>rooms.find(r=>r.key===key)?.name||'Room';
function reviewLines(){
  const walls=wallsFor(steps()),details=roomDetails(actions);
  const checks=reviewRoom(walls,features(),details);
  const matches=(details.checks||[]).map(c=>checkDistance(walls,c)).filter(r=>!r.difference);
  return [currentName()+' · '+($('siteSummary').textContent||'Field survey'),
    ...[commonDuctPlane(features().filter(f=>f.kind==='Duct'),details.slab)].filter(Boolean),
    ...matches.map(result=>result.text), ...checks.map(item=>'Review: '+item.text)];
}
function downloadFile(content,type,suffix){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');
  link.href=url;link.download=currentName().replace(/[^\p{L}\p{N} ._-]/gu,'_')+suffix;
  link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('dxf').onclick=()=>{
  const scene=getScene();
  const points=scene.paths.flatMap(p=>p.points).concat(scene.notes.map(n=>n.p));
  const left=Math.min(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y));
  const lines=reviewLines();
  lines.forEach((text,i)=>scene.notes.push({text,p:{x:left,y:top-(lines.length-i)*75}}));
  downloadFile(exportDxf(scene),'application/dxf',' - measured.dxf');
};
function cornerCheckForm(index){
  const walls=wallsFor(steps()),details=roomDetails(actions),checks=details.checks||[],before=checks[index];
  const points=[origin,...walls.map(w=>w.end)];
  if(distance(points.at(-1),origin)<1e-6 && before?.from!==walls.length && before?.to!==walls.length)points.pop();
  const choices=points.map((p,i)=>'<option value="'+i+'">C'+(i+1)+' · '+(i===0?'start of W1':'end of W'+i)+'</option>').join('');
  openForm('Check site distance','<label>From corner<select id="fromCorner">'+choices+'</select></label><label>To corner<select id="toCorner">'+choices+'</select></label>'+
    '<svg id="cornerPreview" aria-label="Selected measurement across the room"></svg>'+number('checkMm','Tape or laser reading (mm)',.01)+'<p id="checkResult" class="hint"></p>',()=>{
    const c=reading();checkDistance(walls,c);
    const next=[...checks];if(before)next[index]=c;else next.push(c);
    actions=actions.filter(a=>a.type!=='survey').concat({...details,checks:next});
  });
  const reading=()=>({from:Number($('fromCorner').value),to:Number($('toCorner').value),mm:val('checkMm')});
  const show=()=>{
    const host=$('cornerPreview');host.replaceChildren();
    const element=(name,attrs,text)=>{
      const node=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      if(text)node.textContent=text;host.append(node);
    };
    const extent=points.concat(walls.map(w=>along(w,w.length/2,w.rise)));
    const xs=extent.map(p=>p.x),ys=extent.map(p=>p.y);
    const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys),pad=Math.max(width,height,1)*.15;
    host.setAttribute('viewBox',[Math.min(...xs)-pad,Math.min(...ys)-pad,width+2*pad,height+2*pad].join(' '));
    for(const w of walls){
      const r=w.rise?radiusFromRise(w.length,w.rise):0;
      const cmd=w.rise?'A '+r+' '+r+' 0 0 '+(w.rise<0?1:0):'L';
      element('path',{d:'M '+w.start.x+' '+w.start.y+' '+cmd+' '+w.end.x+' '+w.end.y,fill:'none',stroke:'#61767a','vector-effect':'non-scaling-stroke','stroke-width':2});
    }
    const {from,to}=reading(),a=points[from],b=points[to];
    element('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#166a70','stroke-width':2,'vector-effect':'non-scaling-stroke','stroke-dasharray':'5 4'});
    for(const i of new Set([from,to]))element('text',{x:points[i].x,y:points[i].y-pad*.12,'font-size':pad*.52,fill:'#123e44'},'C'+(i+1));
    try{$('checkResult').textContent=checkDistance(walls,reading()).text;}
    catch{$('checkResult').textContent='Use a separate site reading to check the drawing.';}
  };
  $('fromCorner').value=before?.from??0;$('toCorner').value=before?.to??Math.min(2,points.length-1);
  if(before){
    $('checkMm').value=before.mm;$('remove').hidden=false;
    $('remove').onclick=()=>{
      history.push(structuredClone(actions));
      actions=actions.filter(a=>a.type!=='survey').concat({...details,checks:checks.filter((_,i)=>i!==index)});
      sheet.close();persist();
    };
  }
  $('fields').oninput=show;show();
}
$('checkCorners').onclick=()=>cornerCheckForm();
$('roomDetails').onclick=()=>{
  const details=roomDetails(actions);
  openForm('Site details','<label>Site or project<input id="siteName" maxlength="100"></label>'+
    number('slab','Floor to slab (mm)',.01,false),()=>{
    const next={...details,type:'survey',site:$('siteName').value.trim(),slab:$('slab').value?val('slab'):null};
    actions=actions.filter(a=>a.type!=='survey').concat(next);
  });
  $('siteName').value=details.site;
  $('slab').value=details.slab??'';
};
$('handoff').onclick=()=>{
  const objects=features();
  const items=reviewRoom(wallsFor(steps()),objects,roomDetails(actions));
  const level=commonDuctPlane(features().filter(f=>f.kind==='Duct'),roomDetails(actions).slab);
  $('handoffInfo').textContent=[currentName(),items.length?items.length+' to review':'All listed measurements entered',level].filter(Boolean).join(' · ');
  $('reviewItems').replaceChildren(...items.map(item=>{
    const li=document.createElement('li'),btn=document.createElement('button');btn.textContent=item.text;
    btn.onclick=()=>{
      $('handoffSheet').close();
      if(item.target==='details')$('roomDetails').click();
      else if(item.target==='check')cornerCheckForm(item.index);
      else if(item.target==='object')featureForm(objects[item.index].kind,objects[item.index]);
      else if(steps().length){$('wallList').open=true;$('wallList').scrollIntoView({block:'center'});}
      else $('box').focus();
    };
    li.append(btn);return li;
  }));
  $('handoffDxf').disabled=$('dxf').disabled;
  $('handoffPrint').disabled=!steps().length;
  $('fileMessage').textContent='';$('handoffSheet').showModal();
};
$('handoffClose').onclick=()=>$('handoffSheet').close();
$('handoffDxf').onclick=()=>$('dxf').click();
$('handoffPrint').onclick=()=>{$('handoffSheet').close();window.print();};
$('backup').onclick=()=>downloadFile(roomFile(currentName(),actions),'application/json','.field.json');
$('restore').onclick=()=>$('roomFile').click();
$('roomFile').onchange=async()=>{
  const file=$('roomFile').files[0];$('roomFile').value='';
  if(!file)return;
  try{
    if(file.size>2_000_000)throw Error('Room file exceeds 2 MB.');
    const copy=openRoomFile(await file.text());
    if(unsaved)throw Error('Save or back up the current edits before opening another room. Reload after backing up.');
    const next={key:'field-room-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),name:copy.name};
    const raw=JSON.stringify({actions:copy.actions,history:[]});
    localStorage.setItem(next.key,raw);
    rooms.push(next);
    try{switchRoom(next.key);}catch(err){rooms.pop();localStorage.removeItem(next.key);throw err;}
    $('handoffSheet').close();$('status').textContent='Opened '+next.name+' as a separate editable room.';
  }catch(err){$('fileMessage').textContent='Could not open room. '+err.message;}
};
$('layout').onclick=async()=>{
  const input=rectangularInput(steps(),features()), panel=$('options');
  preview=null;draw();panel.replaceChildren();
  if(!input){panel.textContent='Automatic placement currently needs four straight walls forming a closed rectangle. Your measured drawing can still be exported.';return;}
  const revision=JSON.stringify(actions),roomKey=key;
  try{
    const loadData = async name => {
      const response = await fetch(new URL('data/' + name + '.json', plannerRoot));
      if (!response.ok) throw Error('Could not load ' + name + '.');
      return response.json();
    };
    const [{plan}, {quoteFor, inr}, catalog, rules] = await Promise.all([
      import(new URL('src/engine.js', plannerRoot).href),
      import(new URL('src/quote.js', plannerRoot).href),
      loadData('catalog'), loadData('rules')
    ]);
    if(roomKey!==key||revision!==JSON.stringify(actions))return;
    if(features().some(f=>f.kind==='WallFace')){panel.textContent='Review the separate wall faces before placing products in this room.';return;}
    if(features().some(f=>f.pointOnly)){panel.textContent='Measure the fixture diameters before checking product placement.';return;}
    const result=plan({...input,catalog,rules});
    const ducts=features().filter(f=>f.kind==='Duct');
    for(const f of ducts){
      const line=document.createElement('p');line.textContent=featureName(f)+' · '+ductLevel(f,roomDetails(actions).slab);panel.append(line);
    }
    const heading=document.createElement('p');heading.textContent='Whole-room proposals · default catalogue finish · review against approved pre-layout';panel.append(heading);
    for(const option of result.options){
      const d=catalog.designs.find(item=>item.code===option.designCode);
      const quote=quoteFor(option,d,d.colours[0].code);
      const button=document.createElement('button');button.textContent=d.name+' · '+option.units.length+' units · '+inr(quote.subtotal)+' before tax';
      button.onclick=()=>{
        preview={...input,units:option.units};
        draw();
        panel.querySelector('.sheet-summary')?.remove();
        const summary=document.createElement('section');
        summary.className='sheet-summary';
        const title=document.createElement('h2');
        title.textContent=d.name+' · measured placement draft';
        const detail=document.createElement('p');
        detail.textContent='Offsets from the upper-left inside corner. Room '+input.room.L.toFixed(0)+' × '+input.room.W.toFixed(0)+' mm.';
        const list=document.createElement('ol');
        for(const u of option.units){
          const row=document.createElement('li');
          row.textContent=u.code+' · '+u.w+' × '+u.h+' mm · left '+Number(u.x.toFixed(2))+' mm · top '+Number(u.y.toFixed(2))+' mm';
          list.append(row);
        }
        const print=document.createElement('button');
        print.textContent='Print placement draft / PDF';
        print.onclick=()=>window.print();
        summary.append(title,detail,list);
        if(ducts.length){
          const level=document.createElement('p');level.textContent=commonDuctPlane(ducts,roomDetails(actions).slab);summary.append(level);
        }
        summary.append(print);
        panel.append(summary);
      };
      panel.append(button);
    }
    if(result.options.length)panel.querySelector('button').click();
    else heading.textContent=result.messages.join(' ')||'No catalogue layout fits.';
  }catch(err){if(roomKey===key && revision===JSON.stringify(actions))panel.textContent='Planner unavailable. '+err.message;}
};
draw();
new ResizeObserver(()=>draw()).observe(board);

async function prepareOffline(){
  const status=$('offlineStatus');
  if(!('serviceWorker' in navigator)){
    status.textContent='Offline reload unavailable';
    return;
  }
  try{
    const registration=await navigator.serviceWorker.register('./offline-worker.js');
    const worker=registration.installing;
    if(worker)worker.addEventListener('statechange',()=>{
      if(worker.state==='redundant'&&!registration.active)status.textContent='Offline setup failed';
    });
    await navigator.serviceWorker.ready;
    const update=()=>{status.textContent=navigator.onLine?'Offline ready':'Working offline';};
    update();window.addEventListener('online',update);window.addEventListener('offline',update);
  }catch{status.textContent='Offline reload unavailable';}
}
prepareOffline();
