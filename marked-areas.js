import {snapGuides} from './plan-measure.js';
import {labelTransform,viewSide,screenAngle,screenScale} from './plan-view.js';
// All boxes are in the measured room's reference frame, in mm. Keep the
// original box immutable so pointer cancellation and undo are lossless.
const eps=1e-6;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const keys=['x','y','w','h'];
const contains=(b,p)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
const same=(a,b)=>keys.every(k=>Math.abs(a[k]-b[k])<eps);
const handles={nw:[0,0],n:[.5,0],ne:[1,0],e:[1,.5],se:[1,1],s:[.5,1],sw:[0,1],w:[0,.5]};

export function dragMark(room,start,handle,dx,dy){
  if(handle==='move')return {...start,x:clamp(start.x+dx,0,room.L-start.w),y:clamp(start.y+dy,0,room.W-start.h)};
  let {x,y}=start,right=x+start.w,bottom=y+start.h;
  // Keep the opposite edge fixed, including for fractional imported lengths.
  if(handle.includes('w'))x=clamp(x+dx,0,right-1);
  if(handle.includes('e'))right=clamp(right+dx,x+1,room.L);
  if(handle.includes('n'))y=clamp(y+dy,0,bottom-1);
  if(handle.includes('s'))bottom=clamp(bottom+dy,y+1,room.W);
  return {x,y,w:right-x,h:bottom-y};
}
export function markError(room,regions,index,b){
  if(!keys.every(k=>Number.isFinite(b[k]))||b.w<1||b.h<1)
    return 'Enter a width and height of at least 1 mm.';
  if(b.x<0||b.y<0||b.x+b.w>room.L+eps||b.y+b.h>room.W+eps)
    return 'This area extends past the room. Reduce its size or move it inward.';
  const other=regions.findIndex((r,i)=>i!==index&&Math.max(b.x-r.x-r.w,r.x-b.x-b.w,b.y-r.y-r.h,r.y-b.y-b.h)<-eps);
  return other<0?'':'Overlap with Area '+(other+1)+'. Keep the areas separate.';
}

// A wall-gap edit can translate one frame or an entire set. Use the original
// membership, so a large move cannot accidentally adopt a neighbouring mark.
// Keep a shared mark fixed when only one of its frames is being adjusted.
export function translatedMarks({room,regions=[]},before,after){
  if(!regions.length||before.length!==after.length)return {regions};
  const moved=regions.map(box=>{
    let delta;
    for(const [i,u] of before.entries()){
      if(!contains(box,{x:u.x+u.w/2,y:u.y+u.h/2}))continue;
      const v=after[i],dx=v.x-u.x,dy=v.y-u.y;
      if(u.w!==v.w||u.h!==v.h||delta&&(Math.abs(dx-delta.dx)>eps||Math.abs(dy-delta.dy)>eps))return box;
      delta={dx,dy};
    }
    if(!delta||Math.abs(delta.dx)+Math.abs(delta.dy)<eps)return box;
    return dragMark(room,box,'move',delta.dx,delta.dy);
  });
  for(const [i,box] of moved.entries()){
    if(box===regions[i])continue;
    const error=markError(room,moved,i,box);
    if(error)return {regions:moved,error};
  }
  return {regions:moved};
}

function grips(box,scale){
  return Object.entries(handles).flatMap(([name,[x,y]])=>{
    if((x===.5&&box.w*scale<50)||(y===.5&&box.h*scale<50))return [];
    return [{name,x:box.x+box.w*x,y:box.y+box.h*y}];
  });
}
export function markHit(regions,index,p,scale,touch){
  const box=regions[index];
  if(!box)return null;
  let nearest,reach=touch?22:10;
  for(const grip of grips(box,scale)){
    const distance=scale*Math.hypot(p.x-grip.x,p.y-grip.y);
    if(distance<reach){reach=distance;nearest=grip.name;}
  }
  if(nearest)return {index,handle:nearest};
  const i=regions.findIndex(r=>contains(r,p));
  return i<0?null:{index:i,handle:'move'};
}

export function markEditor({state,clearSaved,panel,board,world,measure,button,words,put,inputMm,unit,paint,point}){
  const {frame,regions,redo,marks}=state;
  const room=frame.room;
  state.setMarks=(next,index,frames)=>{
    let adjusted=null,active=0;
    if((frames||state.adjusted)&&next.length){
      adjusted=frames||state.changeAreas(next,state.units);
      const issue=state.checkAreas(next,adjusted).issues[0];
      if(issue){describe(selected(),issue+' Original area kept.');return;}
      const box=next[index];
      active=Math.max(0,adjusted.findIndex(u=>contains(box,{x:u.x+u.w/2,y:u.y+u.h/2})));
    }
    state.recordDesign();
    if(!next.length)clearSaved?.();
    redo({regions:next,adjusted,marks:{index:Math.max(0,index)},areaSelected:true,selectedByUser:next.length>=regions.length,
      picking:!next.length,billing:next.length>1?state.billing:'',active},undefined,false);
  };
  const tools=words('div','');tools.className='area-tools';
  panel.append(tools);
  if(state.picking){
    const hint=words('p','Drag an area or tap two opposite corners.');hint.id='markHint';hint.setAttribute('role','status');
    if(state.extending){
      tools.classList.add('next-prompt');
      tools.append(words('strong','Mark the next area'));
    }
    state.stopPicking=()=>state.extending?state.cancelNextArea():redo({mode:regions.length?'marked':'auto',picking:false});
    tools.append(hint,button('Cancel',state.stopPicking));

    return;
  }
  marks.index=clamp(marks.index,0,regions.length-1);
  const boxes=()=>state.resizingArea?.boxes||regions;
  const selected=()=>boxes()[marks.index];
  const selector=words('select','');selector.setAttribute('aria-label','Selected area');
  regions.forEach((r,i)=>selector.add(new Option('Area '+(i+1),String(i))));
  selector.value=String(marks.index);
  const size=words('strong',''),hint=words('p','');
  const cancel=button('Cancel resize',()=>state.cancelResize());
  cancel.hidden=true;cancel.className='cancel-resize';
  hint.className='mark-hint';hint.setAttribute('role','status');
  if(regions.length>1)tools.append(selector);
  tools.append(size,cancel);
  const details=words('details','');details.className='mark-precise';
  const form=words('form','');
  details.append(words('summary','Edit size & position'),form);
  panel.append(hint,details);
  const inputs={};
  for(const [k,name] of [['w','Width'],['h','Height'],['x','From left'],['y','From top']]){
    const label=words('label',name+' ('+unit+')'),field=words('input','');
    field.name=k;field.inputMode='decimal';field.onfocus=()=>field.select();
    inputs[k]=field;label.append(field);form.append(label);
  }
  const message=words('p','');message.setAttribute('role','alert');
  const apply=words('button','Apply');apply.className='primary';
  const originHint=words('small','');
  let currentView;
  function orientFields(){
    const pose=world.viewPose;
    if(currentView===pose)return;
    currentView=pose;
    const left=viewSide('Left',pose).toLowerCase(),top=viewSide('Top',pose).toLowerCase();
    for(const [k,name] of [['x','From '+left],['y','From '+top],['w',pose.rotation%180?'Height':'Width'],['h',pose.rotation%180?'Width':'Height']]){
      inputs[k].previousSibling.textContent=name+' ('+unit+')';
    }
    originHint.textContent='Offsets start at the '+(pose.rotation%180?left+' '+top:top+' '+left)+' of the room bounds.';
  }
  orientFields();
  form.append(originHint,message,
    button('Remove area',()=>state.setMarks(regions.filter((_,i)=>i!==marks.index),Math.min(marks.index,regions.length-2))),apply);
  if(regions.length>1)details.append(button('Clear all areas',()=>state.setMarks([],0)));
  const dimensions=b=>measure(b.w)+' × '+measure(b.h);
  const describe=(b,error='')=>{
    size.textContent=dimensions(b);
    hint.classList.toggle('error',!!error);
    hint.textContent=error||(state.adjusted?'Drag the edge to move the area. Drag a dot to resize.':'Drag a dot to resize or drag inside to move.');
  };
  function sync(){
    selector.value=String(marks.index);message.textContent='';
    describe(selected());
    for(const k of keys)put(inputs[k],selected()[k]);
  }
  sync();
  state.cancelResize=()=>{
    state.resizingArea=null;
    cancel.hidden=true;selector.disabled=false;
    panel.classList.remove('refitting');
    sync();state.restoreAreas?.();
  };
  const replace=async b=>{
    const index=marks.index,old=regions[index];
    const next=regions.map((r,i)=>i===index?b:r);
    if(!state.resizingArea&&state.units?.length&&old.w===b.w&&old.h===b.h){
      state.setMarks(next,index,state.changeAreas(next,state.units));return;
    }
    if(!state.adjusted||!state.refitArea){
      state.setMarks(next,index);return;
    }
    if(same(old,b)){state.cancelResize();return;}
    // Keep a no-fit rectangle editable. The last valid layout stays saved
    // until a replacement passes wall, clearance and height checks.
    const request=state.resizingArea={boxes:next};
    panel.classList.add('refitting');
    cancel.hidden=false;selector.disabled=true;
    panel.scrollTop=0;
    sync();hint.textContent='Finding a fit…';
    state.previewArea(index);state.repaint();paint();
    try{
      const frames=await state.refitArea(next,index);
      if(state.resizingArea!==request||state.markPress||!tools.isConnected)return;
      if(frames){
        panel.classList.remove('refitting');
        state.setMarks(next,index,frames);return;
      }
      // A manually shifted layout can fit even if the search missed it.
      const shifted=state.changeAreas(next,state.units);
      if(!state.checkAreas(next,shifted).issues.length){
        panel.classList.remove('refitting');
        state.setMarks(next,index,shifted);return;
      }
      request.failed=true;
      describe(b,'No frame fits yet. Enlarge this area or move it.');paint();
    }catch(err){
      if(state.resizingArea!==request||!tools.isConnected)return;
      request.failed=true;describe(b,err.message);paint();
    }
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const b=Object.fromEntries(keys.map(k=>[k,inputMm(inputs[k])]));
    message.textContent=markError(room,regions,marks.index,b);
    if(message.textContent)return;
    if(!same(b,selected()))replace(b);
    else details.open=false;
  };
  state.selectMark=(index,focus=true)=>{
    if(focus&&index>=0)state.selectTarget();
    if(index===marks.index||index<0)return;
    marks.index=index;state.syncCommands?.();sync();paint();
    if(focus&&state.units){
      const i=state.units.findIndex(u=>contains(selected(),{x:u.x+u.w/2,y:u.y+u.h/2}));
      if(i!==-1)state.focusUnit(i);
    }
  };
  selector.onchange=()=>state.selectMark(Number(selector.value));
  const scale=()=>screenScale(board.getScreenCTM());
  const hit=e=>markHit(boxes(),marks.index,frame.local(point(e)),scale(),e.pointerType==='touch');
  state.markCursor=e=>{
    const handle=hit(e)?.handle;
    if(!handle||handle==='move'){board.style.cursor=handle||'';return;}
    const [x,y]=handles[handle];
    const angle=screenAngle(frame.angle+Math.atan2(y-.5,x-.5)*180/Math.PI,world.viewPose);
    board.style.cursor=['ew','nwse','ns','nesw'][Math.round(angle/45)%4]+'-resize';
  };
  state.startMark=e=>{
    const match=hit(e);
    if(!match)return false;
    if(state.resizingArea&&match.index!==marks.index)return false;
    if(!state.resizingArea)state.selectMark(match.index);
    state.markPress={id:e.pointerId,handle:match.handle,start:selected(),origin:frame.local(point(e)),
      clientX:e.clientX,clientY:e.clientY};
    return true;
  };
  const reset=(repaint=true)=>{
    if(state.markPress?.handle==='move'&&state.units)state.previewMove?.(state.units);
    state.markPress=null;
    document.body.classList.remove('moving-mark','editing-mark');
    if(repaint)paint();
  };
  state.cancelMark=()=>{
    if(!state.markPress)return;
    reset();if(state.resizingArea)replace(selected());else describe(selected());
  };
  // Hand the visible box directly to the fitting pass. Never repaint the
  // saved dimensions between releasing the grip and showing the pending fit.
  state.finishResize=()=>{
    const d=state.markPress;
    if(!d?.box||d.error||same(d.box,d.start)){
      state.cancelMark();
      if(d?.error&&!state.resizingArea)describe(selected(),d.error+' Original area kept.');
      return;
    }
    reset(false);
    replace(d.box);
  };
  state.moveMark=(e,finish)=>{
    const d=state.markPress,p=frame.local(point(e));
    const moved=Math.hypot(e.clientX-d.clientX,e.clientY-d.clientY)>=(e.pointerType==='touch'?6:3);
    if(!d.box&&!moved){
      if(finish){
        reset();
        if(state.resizingArea){replace(selected());return;}
        const i=state.units?.findIndex(u=>contains(u,p))??-1;
        if(i>=0){state.selectTarget(true,true);state.focusUnit(i);}
      }
      return;
    }
    d.box=dragMark(room,d.start,d.handle,Math.round(p.x-d.origin.x),Math.round(p.y-d.origin.y));
    if(state.guides?.length&&!e.altKey){
      const dx=d.box.x-d.start.x,dy=d.box.y-d.start.y;
      const frames=d.handle==='move'?(state.units||[]).filter(u=>state.areaFor(u)===marks.index)
        .map(u=>({...u,x:u.x+dx,y:u.y+dy})):[];
      d.box=snapGuides(state.guides,d.box,room,7/scale(),d.handle,frames);
    }
    d.error=markError(room,regions,marks.index,d.box);
    describe(d.box,d.error);
    if(!finish){
      if(d.handle==='move'&&state.units){
        const boxes=regions.map((b,i)=>i===marks.index?d.box:b);
        state.previewMove?.(state.changeAreas(boxes,state.units));
        document.body.classList.add('moving-mark');
      }
      document.body.classList.add('editing-mark');paint();return;
    }
    if(d.handle!=='move'){state.finishResize();return;}
    reset();
    if(d.error){if(state.resizingArea)replace(selected());else describe(selected(),d.error+' Original area kept.');return;}
    if(!same(d.box,d.start))replace(d.box);
    else if(state.resizingArea)replace(selected());
    else describe(selected());
  };
  state.drawGrips=(group,box)=>{
    orientFields();
    const s=scale(),d=state.markPress,colour=d?.error?'#b13625':'#006959';
    const add=(name,attrs)=>{
      const el=document.createElementNS(group.namespaceURI,name);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
      group.append(el);return el;
    };
    for(const g of grips(box,s)){
      const p=frame.world(g),corner=g.name.length===2;
      add('circle',{cx:p.x,cy:p.y,r:(corner?6:4.5)/s,'data-mark-grip':g.name,fill:corner?'white':colour,
        stroke:corner?colour:'white','stroke-width':2,'vector-effect':'non-scaling-stroke'});
    }
    if(d?.box){
      const p=frame.world({x:box.x+box.w/2,y:box.y+box.h/2});
      const text=dimensions(box),width=text.length*6.9+22;
      const transform='translate('+p.x+' '+p.y+') scale('+(1/s)+')';
      add('rect',{x:-width/2,y:-14,width,height:28,rx:8,transform,fill:colour});
      add('text',{transform:transform+' '+labelTransform(0,world.viewPose),'text-anchor':'middle',y:4,fill:'white','font-size':12,'font-weight':600}).textContent=text;
    }
  };
}
