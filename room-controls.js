import {pointTypes} from './kitchen.js';
import {roomMap} from './room-map.js';
import {recordDaylight} from './room-tour.js';
import {hours,timeStrip} from './daylight.js';
import {sitePhoto} from './room-photo.js';
import {slice,wallDistances} from './room-inspect.js';
import {hindi} from './field-language.js';

const tr=s=>document.documentElement.lang==='hi'?hindi(s):s;
const text=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
const swatch={Beam:'#468863',Duct:'#307990',FirePipe:'#cb3829',Pipe:'#367788',ACPipe:'#367788',Column:'#293636',SunkenSlab:'#8663a3',Panel:'#c28c39'};
function section(svg,model,selected,axis,at,measure,choose,check){
  const other=axis==='x'?'y':'x',wallPoints=model.items.filter(i=>i.kind==='Wall').flatMap(i=>i.points);
  const min=Math.min(...wallPoints.map(p=>p[other])),max=Math.max(...wallPoints.map(p=>p[other]));
  const W=Math.max(220,svg.clientWidth),H=Math.max(130,svg.clientHeight),h=model.h;
  const scale=Math.min((W-36)/(max-min),(H-75)/h),X=x=>W/2+(x-(min+max)/2)*scale,Y=y=>(H+(h-2*y)*scale)/2;
  svg.replaceChildren();svg.setAttribute('viewBox',[0,0,W,H].join(' '));
  const add=(tag,attrs,title)=>{
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(title!=null)el.textContent=title;
    svg.append(el);return el;
  };
  const line=(a,b,x,y,c='#233f39')=>add('line',{x1:a,y1:b,x2:x,y2:y,stroke:c,'stroke-width':1.5});
  const label=(x,y,s)=>add('text',{x,y,'text-anchor':'middle','font-size':12,fill:'#193c32',stroke:'#fafbf7','stroke-width':4,'paint-order':'stroke'},s);
  for(const [a,b] of slice(wallPoints,axis,at)){
    add('rect',{x:X(a),y:Y(h),width:(b-a)*scale,height:h*scale,fill:'#fff',stroke:'#bfcac3'});
    for(const z of [0,h])line(X(a),Y(z),X(b),Y(z));
  }
  label(W/2,Y(h)-12,tr('Ceiling')+' · '+measure(h));label(W/2,Y(0)+19,tr('Floor'));
  let anchor;
  for(const item of model.items){
    if(item.kind==='Wall'||item.opening){
      const pts=item.points;
      for(let n=1;n<pts.length;n++){
        const p=pts[n-1],q=pts[n];
        if((p[axis]<=at)===(q[axis]<=at))continue;
        const x=X(p[other]+(q[other]-p[other])*(at-p[axis])/(q[axis]-p[axis]));
        if(item.opening&&!item.f.openSide&&![item.lo,item.hi].every(Number.isFinite))continue;
        const lo=item.lo??0,hi=item.hi??h;
        const edge=line(x,Y(lo),x,Y(hi),item===selected?'#d98816':item.opening?'#a3dbe1':'#9ba69c');
        edge.setAttribute('stroke-width',item===selected?6:item.opening?4:2);
        edge.onclick=()=>choose(item,true);
        if(item===selected)anchor={x,y:Y(lo),z:lo};
      }
      continue;
    }
    if(item.zone)continue;
    const spans=item.sprinkler&&Math.abs(item[axis==='x'?'cx':'cy']-at)<30?
      [[item['c'+other]-25,item['c'+other]+25]]:slice(item.points,axis,at);
    for(const [a,b] of spans){
      const lo=item.lo??item.hi,hi=item.hi??lo;
      if(!Number.isFinite(lo))continue;
      const c=item.status==='bad'?'#b72423':swatch[item.kind]||'#587778',active=item===selected;
      const attr={stroke:active?'#03312d':c,fill:c,'fill-opacity':active?.8:.38,'stroke-width':active?2:1.3,
        'stroke-dasharray':item.reason||item.approx?'4 2':'none',cursor:'pointer'};
      const round=item.diameter&&Math.abs((b-a)-item.diameter)<.05;
      const el=round?add('circle',{...attr,cx:X((a+b)/2),cy:Y((hi+lo)/2),r:(hi-lo)*scale/2}):
        add('rect',{...attr,x:X(a),width:(b-a)*scale,y:Y(hi),height:Math.max(2,(hi-lo)*scale)});
      el.onclick=()=>choose(item,true);
      if(active)anchor={x:X((a+b)/2),y:Y(lo),z:lo};
    }
  }
  if(anchor){
    const {x,y,z}=anchor;
    if(z>0){
      line(x,y,x,Y(0),'#138568').setAttribute('stroke-dasharray','4 4');
      for(const v of [y,Y(0)])add('circle',{cx:x,cy:v,r:3,fill:'#138568'});
      label(Math.max(60,Math.min(W-60,x)),(y+Y(0))/2,measure(z));
    }
  }else label(W/2,H-5,tr('Move the cut to see this item'));
  if(check?.point&&Math.abs(check.point[axis]-at)<.1&&Number.isFinite(check.mm)){
    const {a,b}=check;
    const lo=Math.min(a.hi,b.hi),hi=Math.max(a.lo,b.lo);
    if([a.hi,b.hi,a.lo,b.lo].every(Number.isFinite)){
      const x=X(check.point[other]),y=Y((lo+hi)/2);
      const c=check.status==='bad'?'#bb382b':check.status==='clear'?'#14735f':'#b25b14';
      const lx=x>W/2?W*.26:W*.74,ly=Math.min(H-19,y+Math.min(50,H*.23));
      line(x,Y(lo),x,Y(hi),c).setAttribute('stroke-width',4);
      for(const z of [lo,hi])line(x-6,Y(z),x+6,Y(z),c);
      line(x,y,lx,ly-4,c);
      const note=label(lx,ly,tr(check.why)+' · '+measure(check.mm));
      note.setAttribute('fill',c);
      if(note.getComputedTextLength()>W*.49){note.setAttribute('textLength',W*.49);note.setAttribute('lengthAdjust','spacingAndGlyphs');}
    }
  }
}

export function controls(dialog,model,api,opts,bind){
  const $=id=>dialog.querySelector('#'+id),stage=$('roomStage'),bar=$('viewTools'),detail=$('roomDetail'),svg=$('roomSlice');
  const measure=opts.measure??(n=>Math.round(n)+' mm');
  const marker=text('div','');marker.id='viewHeight';marker.hidden=true;stage.append(marker);
  let item,cut=false,axis='x',at=0,present=false,point,check;
  const name=a=>a.label.replace(/^([^#·]+)(.*)$/,(_,label,num)=>tr(label)+num);
  const button=(root,id,value,fn)=>{
    const b=text('button',tr(value));b.type='button';b.id=id;b.onclick=fn;root.append(b);return b;
  };
  const options=(root,id,choices,fn)=>{
    const sel=document.createElement('select');sel.id=id;
    for(const [value,label] of choices)sel.add(new Option(tr(label),value));
    sel.onchange=()=>fn(sel.value);root.append(sel);return sel;
  };
  const status=(a)=>({review:'△ ',bad:'! ',clear:'✓ '}[a.status]||'')+name(a);
  const inventory=model.items.filter(i=>!i.panel);
  const flags=inventory.filter(a=>['review','bad'].includes(a.status));
  bar.replaceChildren();detail.replaceChildren();bar.hidden=false;detail.hidden=true;svg.toggleAttribute('hidden',true);
  const inspect=button(bar,'viewInspect','Check site',()=>mode(false)),show=button(bar,'viewPresent','Show client',()=>mode(true));
  const inspectBar=text('div',''),styles=text('div','');
  bar.append(inspectBar,styles);
  const list=options(inspectBar,'viewItems',[['',tr('Choose item')+(flags.length?' · '+flags.length+' '+tr('to check'):'')],...
    [...flags,...inventory.filter(a=>!flags.includes(a)),...model.items.filter(a=>a.panel)].map(a=>[a.id,status(a)])],
    id=>{
      const target=model.items.find(a=>a.id===id);
      if(target?.kind==='Wall'&&!cut)front(target);else choose(target);
    });
  list.setAttribute('aria-label',tr('Choose item'));
  const sectionBtn=button(inspectBar,'viewCut','Section',()=>{if(!item)choose(flags.find(a=>a.checks.some(c=>c.point))||inventory.find(a=>a.f)||inventory[0]);setCut(!cut);});
  const xray=button(inspectBar,'viewXray','X-ray',()=>{
    api.back();api.xray=!api.xray;xray.setAttribute('aria-pressed',String(api.xray));api.update();
  });
  xray.setAttribute('aria-pressed','false');
  const floor=options(styles,'viewFloor',[['oak','Oak'],['marble','Marble'],['tile','Tile']],v=>api.floor(v));
  floor.setAttribute('aria-label',tr('Floor'));

  const lights=button(styles,'viewLights','Lights on',()=>{api.fade(!api.lights);lights.textContent=tr(api.lights?'Lights on':'Lights off');});
  lights.hidden=!model.design;
  const compare=options(styles,'viewCompare',[['0','Design'],['-1','Before'],...(opts.alternatives||[]).map((o,i)=>[String(i+1),(i+1)+' · '+o.label])],v=>api.variant(+v));
  compare.hidden=!model.design;compare.setAttribute('aria-label',tr('Compare'));
  function swing(){
    api.doors=!api.doors;
    for(const button of [doors,siteDoors]){
      button.textContent=tr(api.doors?'Close doors':'Open doors');
      button.setAttribute('aria-pressed',String(api.doors));
    }
    api.swing();
  }
  const doors=button(styles,'viewDoors','Open doors',swing);
  const siteDoors=button(inspectBar,'siteDoors','Open doors',swing);
  doors.hidden=siteDoors.hidden=!api.hasDoors;
  const image=button(styles,'viewImage','Save image',()=>api.capture(false));
  async function preparePreview(render){
    strip.pause();
    const wait=text('dialog','');
    wait.className='day-progress';
    const label=text('strong',tr('Preparing client preview…'));
    wait.append(label);button(wait,'cancelDay','Cancel',()=>wait.close());
    dialog.append(wait);wait.showModal();
    try{
      return await render((n,count)=>{
        label.textContent=tr('Preparing client preview…')+' '+n+' / '+count;
        return wait.open&&dialog.open;
      },wait);
    }finally{wait.close();wait.remove();}
  }
  const attach=withTour=>preparePreview(progress=>api.capture(true,withTour,progress));
  const quote=button(styles,'viewAttach','Add to quote',async()=>{
    if(opts.attached){opts.attach(null);opts.attached=false;}
    else try{if(await attach())opts.attached=true;}
    catch{toggleStudio(true);message.textContent=tr('Could not save the preview. Try again.');}

    quote.textContent=tr(opts.attached?'Remove from quote':'Add to quote');
  });
  quote.hidden=!opts.attach||!model.design;
  if(opts.attached)quote.textContent=tr('Remove from quote');
  const studio=text('section','');studio.className='room-studio';studio.hidden=true;
  dialog.append(studio);
  const studioToggle=button(styles,'viewStudio','Studio',()=>toggleStudio(studio.hidden));
  const head=text('div','');head.className='studio-row';
  head.append(text('strong',tr('Studio')));studio.append(head);
  const done=button(head,'studioDone','Done',()=>toggleStudio(false));
  function toggleStudio(on){
    studio.hidden=!on;studioToggle.setAttribute('aria-expanded',String(on));
    if(on)done.focus({preventScroll:true});
  }
  const field=label=>{const l=text('label',tr(label));studio.append(l);return l;};
  options(field('Walls'),'viewFinish',[['ivory','Ivory'],['sand','Sand'],['sage','Sage'],['mist','Mist'],['oak','Oak panels'],['paper','Wallpaper']],v=>api.wall(v));
  if(api.hasWindows)options(field('Curtains'),'viewCurtains',[['off','None'],['on','Sheers']],value=>{
    api.curtains=value==='on';api.update();
  });
  const pots=field('Hanging plants');
  options(pots,'viewPlanters',[['coir','Coir basket'],['ivory','Ivory pots'],['clay','Clay pots'],['none','None']],v=>{
    api.planterFinish=v;api.update();
  });
  const potNote=text('small',tr('Preview only. Pots are not included in the quote.'));
  studio.append(potNote);
  const strip=timeStrip(i=>{
    if(api.compare&&+range.value>60){range.value='42';slide();}
    api.setTime(hours[i][0],true);
  },1,tr);
  $('viewBody').after(strip.row);
  if(model.design){
    const label=field('Brightness'),range=document.createElement('input'),value=text('output','100%');
    Object.assign(range,{id:'viewBrightness',type:'range',min:5,max:100,value:100,step:5});
    label.append(range,value);
    range.oninput=()=>{
      value.textContent=range.value+'%';api.lights=true;lights.textContent=tr('Lights on');api.dim(Number(range.value)/100);
    };
  }
  const tools=text('div','');tools.className='studio-grid';studio.append(tools);
  const message=text('small','');message.setAttribute('role','status');studio.append(message);
  const stop=button(stage,'tourStop','Stop',()=>api.stop());
  stop.hidden=true;
  function play(record){
    strip.pause();
    toggleStudio(false);
    dialog.classList.add('touring');stop.hidden=false;
    const finish=()=>{dialog.classList.remove('touring');stop.hidden=true;};
    try{api.tour(record,finish);}
    catch{finish();toggleStudio(true);message.textContent=tr('Recording unavailable. Try the tour.');}
  }
  const tour=button(tools,'playTour','Play tour',()=>play(false));
  const video=button(tools,'saveTour','Save video',()=>play(true));
  tour.hidden=video.hidden=!api.hasCorners;
  const dayVideo=button(tools,'saveDay','Save daylight video',async()=>{
    try{
      await preparePreview(async(progress,wait)=>{
        const data=await api.daylightFrames(progress);
        if(data&&wait.open)await recordDaylight(data.frames,wait,tr);
      });
    }catch{message.textContent=tr('Recording unavailable. Try the tour.');}
  });
  dayVideo.hidden=!model.design;
  const file=document.createElement('input');
  file.type='file';file.accept='image/jpeg,image/png,image/webp,image/heic';file.hidden=true;file.id='roomPhoto';
  studio.append(file);
  const photo=button(tools,'viewPhoto','Site photo',()=>{file.value='';file.click();});
  photo.hidden=!model.design;
  file.onchange=()=>{
    if(!file.files[0])return;
    toggleStudio(false);
    try{sitePhoto(file.files[0],api.ceilingStamp(),tr);}
    catch{toggleStudio(true);message.textContent=tr('Choose a JPG or PNG photo.');}
  };
  const add360=button(tools,'view360','Add 360° to quote',async()=>{
    try{
      if(await attach(true)){
        opts.attached=true;quote.textContent=tr('Remove from quote');
        message.textContent=tr('360° view added to the client link. Print uses the current image.');
      }
    }catch{message.textContent=tr('Could not save 360°. Try a still image.');}
  });
  add360.hidden=quote.hidden||!api.hasCorners;
  const hint=text('small',tr('Finishes and sunlight are illustrative.'));studio.append(hint);
  bind(dialog,'cancel',ev=>{
    if(!studio.hidden){ev.preventDefault();toggleStudio(false);}
    else if(!stop.hidden){ev.preventDefault();api.stop();}
  });
  const more=button(bar,'viewWalkMore','More',()=>{
    more.setAttribute('aria-expanded',String(more.getAttribute('aria-expanded')!=='true'));
  });
  styles.id='clientTools';
  more.setAttribute('aria-controls',styles.id);
  more.setAttribute('aria-expanded','false');
  const wide=button(bar,'viewWide','⛶',()=>{
    dialog.classList.toggle('theatre');
    if(present){
      dialog.classList.add('showcase','theatre');
      restore.focus({preventScroll:true});
    }
  });
  function exitShowcase(){
    dialog.classList.remove('showcase','theatre');
    wide.focus({preventScroll:true});
  }
  const restore=button(stage,'viewRestore','Show controls',exitShowcase);
  bind(dialog,'cancel',e=>{
    if(dialog.classList.contains('showcase')){e.preventDefault();exitShowcase();}
  });
  wide.setAttribute('aria-label',tr('Full screen'));
  const corner=button(stage,'viewCorner','Corner view',()=>api.corner());
  corner.hidden=!api.hasCorners;
  const closeUp=button(stage,'viewCloseUp','Close-up',()=>api.closeUp?.());
  closeUp.hidden=true;
  const wipe=text('div','');wipe.id='viewWipe';wipe.hidden=true;
  const before=document.createElement('canvas');before.setAttribute('aria-hidden','true');
  const range=document.createElement('input');
  Object.assign(range,{type:'range',min:'0',max:'100',step:'1',value:'50'});
  range.setAttribute('aria-label',tr('Before / After'));
  const handle=text('span','↔');handle.setAttribute('aria-hidden','true');
  const left=text('b',tr('Before')),right=text('b',tr('After'));
  wipe.append(before,left,right,handle,range);stage.append(wipe);
  function slide(){
    const percent=Number(range.value);
    wipe.style.setProperty('--split',percent+'%');
    left.hidden=percent<25;right.hidden=percent>75;
    range.setAttribute('aria-valuetext',tr('Before')+' '+percent+'%, '+tr('After')+' '+(100-percent)+'%');
  }
  range.oninput=slide;
  const split=button(stage,'viewSplit','Before / After',()=>comparison(!api.compare));
  split.hidden=true;split.setAttribute('aria-pressed','false');
  function comparison(on){
    api.compare=on?before:null;wipe.hidden=!on;
    split.setAttribute('aria-pressed',String(on));
    split.textContent=tr(on?'Done':'Before / After');
    if(on){range.value='42';slide();range.focus({preventScroll:true});}
    else{before.width=before.height=1;}
    image.disabled=on;quote.disabled=on;
    api.redraw();
  }
  const walk=$('viewWalk');walk.replaceChildren();
  const stick=text('div','');stick.id='walkStick';
  stick.setAttribute('role','group');stick.setAttribute('aria-label',tr('Drag to walk'));
  stick.append(text('i',''));
  for(let i=0;i<4;i++)stick.append(text('b',''));
  const tip=text('span',tr('Drag to walk · Swipe to look'));
  tip.id='walkTip';
  walk.append(stick,tip);
  const viewHint=dialog.querySelector('.roomHint'),defaultHint=viewHint.textContent;
  const walkHint=tr(matchMedia('(pointer: coarse)').matches?'Tap the floor to walk. Swipe to look.':'Tap the floor or use arrow keys to walk. Drag to look.');
  const look=button(walk,'lookUp','Look up',()=>api.lookUp());
  const slider=$('sliceRange');
  function paint(){if(cut&&item)section(svg,model,item,axis,at,measure,choose,check);}
  function position(){
    const walls=model.items.filter(i=>i.kind==='Wall');
    const lo=Math.min(...walls.map(w=>w[axis])),hi=Math.max(...walls.map(w=>w[axis.toUpperCase()]));
    slider.min=lo+.01;slider.max=hi-.01;slider.step='any';
    slider.value=point?.[axis]??item['c'+axis];at=+slider.value;paint();
  }
  slider.oninput=()=>{at=+slider.value;paint();};
  $('sliceAxis').onclick=()=>{axis=axis==='x'?'y':'x';position();};
  function setCut(value){
    if(value){api.cancelTrip();api.back();}
    cut=value;dialog.classList.toggle('cutting',cut);
    if(cut)walk.hidden=true;
    sectionBtn.textContent=tr(cut?'Back to 3D':'Section');
    svg.toggleAttribute('hidden',!cut);$('sliceTools').hidden=!cut;
    if(cut)position();
    api.update();
  }
  function front(a,fixture){
    if(!a)return;
    if(cut)setCut(false);
    if(!present&&a!==item)choose(a);
    const walls=dialog.querySelector('[data-room-layer="walls"]');
    if(walls?.getAttribute('aria-pressed')==='false')walls.click();
    if(fixture){
      const services=dialog.querySelector('[data-room-layer="services"]');
      if(services?.getAttribute('aria-pressed')==='false')services.click();
    }
    api.faceWall(a.wall.index,fixture);
  }
  function focusFitting(fixture){
    for(const b of detail.querySelectorAll('[data-fitting]')){
      const active=fixture?.code===b.dataset.fitting;
      b.setAttribute('aria-pressed',String(active));
      if(active)b.scrollIntoView({block:'nearest'});
    }
  }
  const map=roomMap(stage,model,bind,api,front,()=>choose(null));
  function choose(a,keep=false){
    if(present)return;
    if(a)api.cancelTrip();
    if(api.facing()!=null&&a?.kind!=='Wall')api.back();
    opts.selection?.(a);
    detail.scrollTop=0;item=a;list.value=a?.id||'';detail.hidden=!a;detail.replaceChildren();
    api.highlight(a);
    if(!a){setCut(false);return;}
    check=a.checks[0];point=check?.point;
    if(!keep)axis=a.X-a.x>=a.Y-a.y?'x':'y';
    const title=text('strong',name(a));detail.append(title);
    button(detail,'viewHide','×',()=>choose(null)).setAttribute('aria-label',tr('Close'));
    const values=text('div','');values.className='roomValues';detail.append(values);
    const add=(label,v)=>{if(Number.isFinite(v))values.append(text('span',tr(label)+' · '+measure(v)));};
    if(a.kind==='Wall'){add('Length',a.wall.length);add('Height',model.h);}
    if(a.opening){add('Width',a.f.span);add('Height',a.f.height);add('Drop from slab',a.f.topDrop);}
    if(a.diameter)add('Diameter',a.diameter);
    if(a.f?.route&&a.f.route.length)add('Run length',a.f.route.length);
    if(a.panel){add('Width',a.panel.unit.w);add('Length',a.panel.unit.h);}
    if(a.f&&!a.f.outline&&!a.diameter&&!a.opening&&!a.host&&!a.sprinkler){add('Length',a.f.span);add('Width',a.f.width);}
    if(a.kind!=='Wall'){
      add(a.panel?'Proposed finished height':a.diameter?'Floor to pipe bottom':'Floor to bottom',a.lo);
      add(a.panel?'Proposed top':'Floor to top',a.hi);
      if(!a.panel&&!a.opening&&!a.zone){
        const slab=a.f.localSlab??a.f.upperLevel??model.plan.slab;
        if(slab!==model.plan.slab)add('Local slab height',slab);
        if(Number.isFinite(a.lo)&&Number.isFinite(slab))add('Slab to bottom',slab-a.lo);
        if(a.mismatch){
          if(Math.abs(a.f.underside-a.lo)>.005)add('Recorded floor to bottom',a.f.underside);
          if(Math.abs(slab-a.lo-a.f.drop)>.005)add('Recorded drop',a.f.drop);
        }
      }
    }
    if(a.reason||a.approx)values.prepend(text('em',[a.reason,a.approx&&!a.panel?'Estimated':''].filter(Boolean).map(tr).join(' · ')));
    const actions=text('div','');actions.className='roomActions';detail.append(actions);
    if(a.kind==='Wall'){
      button(actions,'wallFront','Face wall',()=>front(a));
      const fixtures=(model.plan.fixtures||[]).filter(p=>p.wall===a.wall.index);
      if(fixtures.length){
        const points=text('div','');points.className='wallFittings';
        for(const [i,f] of fixtures.entries()){
          const size=f.round?'Ø '+measure(f.width):measure(f.width)+' × '+measure(f.height);
          const label=tr(pointTypes[f.type]?.[0]||'')+' · '+f.code;
          const b=button(points,'wallFitting'+i,label,()=>front(a,f));
          b.dataset.fitting=f.code;
          b.setAttribute('aria-pressed','false');
          b.append(text('small',size+' · '+tr('Left')+' '+measure(f.left)+' · '+tr('Floor')+' '+measure(f.bottom)));
        }
        detail.append(points);
      }
    }
    if(opts.jump&&!a.panel){
      button(actions,'viewPlan','Show in plan',()=>opts.jump(a,false));
      button(actions,'viewEdit','Edit measurement',()=>opts.jump(a,true,api.pose()));
    }
    if(a.checks.length){
      const summary=text('div','');summary.id='viewIssue';
      function describe(c){
        const other=c.a===a?c.b:c.a;
        summary.dataset.state=c.status;
        summary.textContent=(other?name(other)+' · ':'')+tr(c.why)+(Number.isFinite(c.mm)?' '+measure(c.mm):'')+(c.limit?' / '+measure(c.limit):'');
      }
      describe(check);
      detail.insertBefore(summary,values);
      const checks=options(detail,'viewChecks',a.checks.map((c,i)=>{
        const other=c.a===a?c.b:c.a;
        return [i,(other?name(other)+' · ':'')+tr(c.why)+(Number.isFinite(c.mm)?' '+measure(c.mm):'')+(c.limit?' / '+measure(c.limit):'')];
      }),i=>{check=a.checks[i];point=check.point;describe(check);checks.dataset.state=check.status;setCut(true);});
      checks.hidden=a.checks.length===1;detail.insertBefore(checks,actions);checks.dataset.state=a.checks[0].status;checks.setAttribute('aria-label',tr('Clearances'));
    }
    const gaps=wallDistances(model,a);
    if(gaps.length){
      const details=text('details','');details.append(text('summary',tr('Wall gaps')));
      for(const g of gaps)details.append(text('span',tr(g.side)+' '+measure(g.mm)+' '));
      detail.append(details);
    }
    if(cut&&!keep)position();else paint();
  }
  function mode(value){
    api.cancelTrip();api.back();
    if(api.compare)comparison(false);
    toggleStudio(false);
    if(value){api.xray=false;xray.setAttribute('aria-pressed','false');choose(null);}
    strip.pause();strip.row.hidden=!value;
    present=value;
    styles.hidden=!present;inspectBar.hidden=present;
    inspect.setAttribute('aria-pressed',String(!present));show.setAttribute('aria-pressed',String(present));
    dialog.classList.toggle('presenting',present);
    if(!present){compare.value='0';api.variant(0);}
    api.present=present;api.update();
  }
  mode(false);
  if(opts.resume)choose(model.items.find(i=>i.id===opts.resume.id));
  else if(Number.isInteger(opts.eptWall))front(model.items[opts.eptWall]);
  return {choose,paint,map,focusFitting,mark(top,foot){
    marker.hidden=true;
    if(!item||cut||present||!top||!foot||!(item.lo>0)||item.kind==='Wall')return;
    const w=stage.clientWidth,h=stage.clientHeight;
    const x=(top.x+1)*w/2,y=(1-top.y)*h/2;
    if(Math.abs(top.z)>1||Math.abs(foot.z)>1||x<0||x>w||y<0||y>h)return;
    const dx=(foot.x-top.x)*w/2,dy=(top.y-foot.y)*h/2,len=Math.hypot(dx,dy);
    if(len<22)return;
    marker.hidden=false;
    const degrees=Math.atan2(dy,dx);
    Object.assign(marker.style,{left:x+'px',top:y+'px',width:len+'px',transform:'rotate('+degrees+'rad)'});
    const tag=text('span',(item.approx?'≈ ':'')+tr('Floor')+' · '+measure(item.lo));
    tag.style.transform='translate(-50%,-50%) rotate('+(-degrees)+'rad)';
    marker.replaceChildren(tag);
  },sync(inside,eligible,primary,hasProduct,lookingUp){
    pots.hidden=!api.hasPlanters()||!hasProduct;
    potNote.hidden=pots.hidden||api.planterFinish==='none';
    tour.disabled=video.disabled=!!api.compare;
    photo.disabled=!primary||!!api.compare;
    dayVideo.disabled=add360.disabled=!eligible||!!api.compare;
    look.classList.toggle('ahead',lookingUp);
    const lookLabel=tr(lookingUp?'Look ahead':'Look up');
    if(look.textContent!==lookLabel)look.textContent=lookLabel;
    split.hidden=!present||!hasProduct||inside||cut;
    if(split.hidden&&api.compare)comparison(false);
    const walkText=tr(inside?'Exit walk':'Walk');
    const help=inside?walkHint:api.facing()!=null?tr('Front view · Tap a fitting to zoom'):defaultHint;
    if(viewHint.textContent!==help)viewHint.textContent=help;
    const walkLabel=$('orbitInside').querySelector('span');
    if(walkLabel.textContent!==walkText)walkLabel.textContent=walkText;
    closeUp.hidden=!api.closeUp||!primary||inside||cut;
    if((!inside||cut||!present)&&more.getAttribute('aria-expanded')==='true')more.setAttribute('aria-expanded','false');
    walk.hidden=!inside||cut;quote.disabled=!eligible||!!api.compare;image.disabled=cut||!!api.compare;
  },dispose(){
    map.dispose();strip.dispose();
    for(const n of [bar,walk,detail,svg]){n.replaceChildren();n.toggleAttribute('hidden',true);}
    $('orbitInside').querySelector('span').textContent=tr('Walk');viewHint.textContent=defaultHint;
    api.compare=null;wipe.remove();split.remove();restore.remove();dialog.classList.remove('showcase');
    marker.remove();studio.remove();stop.remove();dialog.classList.remove('touring');
    corner.remove();closeUp.remove();$('sliceTools').hidden=true;slider.oninput=$('sliceAxis').onclick=null;
    dialog.classList.remove('theatre','presenting','cutting');
  }};
}
