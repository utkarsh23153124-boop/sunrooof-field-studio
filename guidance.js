import {diagram,lessons,lessonFor,captions,pointLesson,planeLesson} from './measurement-lessons.js';
import {hindi} from './field-language.js';

const source=new WeakMap(),attributes=new WeakMap();
const original=node=>{
  const saved=source.get(node);
  return saved&&node.data===saved.hi?saved.en:node.data;
};
export function englishText(node){
  if(!node)return '';
  if(node.nodeType===3)return original(node);
  if(node.matches?.('input,select,[data-guide]'))return '';
  return Array.from(node.childNodes,englishText).join('');
}

const icon='<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>';
const el=(tag,cls,content='')=>{
  const node=document.createElement(tag);node.className=cls;node.textContent=content;
  node.dataset.guide='';return node;
};
function button(name,action,cls=''){
  const node=el('button',cls,name);node.type='button';
  node.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action();});
  return node;
}
const key='field-guidance-v1';
const measureFields='input[data-length],input.height-mm,#tapSizes input:not(#tapDestination),#gapMm,#productGap,#edgeDistance,#beamGap,#nearGap,#farGap,#inkNumber,#options input[inputmode=decimal],.plan-setting input,.product-gap input,#deg,#rotation,#routeAngle';
const skip='[data-guide],script,style,textarea,#rooms,#roomNameDisplay,#siteNotes,#frontPrint,#printReview,.open-room,.client-name,[data-user-text]';
const byId=id=>document.getElementById(id);
export function installGuidance(attachUnits=()=>{}){
  let lang='en',mode='tap',rate=1;
  const rates=[0.85,1,1.15];
  try{
    const prefs=JSON.parse(localStorage.getItem(key));
    if(prefs?.lang==='hi')lang='hi';
    if(rates.includes(prefs?.rate))rate=prefs.rate;
    if(['auto','off'].includes(prefs?.mode))mode=prefs.mode;
  }catch{}
  function savePreference(){
    try{localStorage.setItem(key,JSON.stringify({lang,mode,rate}));}catch{}
  }
  const t=(en,hi)=>lang==='hi'?hi:en;
  const settings=byId('guideSettings'),panel=el('section','lesson'),viewer=el('dialog','lesson-viewer');
  viewer.id='lessonViewer';panel.id='measurementGuide';
  document.body.append(viewer);
  let lastPointGuide='';
  let field=null,topic='start',audio=null,utterance=null,playing=false,paused=false,error='',sequence=0;
  let ready=false,finished=false;
  const status=el('span','lesson-error');status.setAttribute('role','status');
  const controls=el('div','lesson-buttons');
  const speech=window.speechSynthesis;
  const deviceSpeechRate=()=>(lang==='en' ? 0.90 : 0.94)*rate;
  function playback(){
    controls.replaceChildren();
    if(mode!=='off'){
      const main=button('',()=>playing?pauseOrResume():listen(),'lesson-listen');
      main.innerHTML=playing?(paused?'▶':'Ⅱ'):finished?'↻':icon;
      main.setAttribute('aria-label',playing?(paused?t('Resume','आगे सुनें'):t('Pause','रोकें')):finished?t('Replay','फिर सुनें'):t('Listen','सुनें'));
      if(viewer.open)main.append(' '+main.getAttribute('aria-label'));
      controls.append(main);
      if(viewer.open){
        const speed=el('select','lesson-speed');
        speed.setAttribute('aria-label',t('Voice speed','बोलने की रफ़्तार'));
        const labels=[t('Slower','धीरे'),t('Normal','सामान्य'),t('Faster','तेज़')];
        rates.forEach((v,i)=>speed.add(new Option(labels[i]+' · '+v+'×',String(v),false,v===rate)));
        speed.onchange=()=>{
          rate=Number(speed.value);savePreference();
          if(audio)audio.playbackRate=rate;
          // A device speech voice only accepts a rate before it starts.
          if(utterance&&!paused)listen();
        };
        controls.append(speed);
      }
      if(playing){
        const stopBtn=button('■',stop,'lesson-stop');stopBtn.setAttribute('aria-label',t('Stop','बंद करें'));controls.append(stopBtn);
      }
    }
    status.textContent=error;
  }
  function stop(completed=false){
    finished=completed===true;
    sequence++;
    if(audio){
      audio.onended=audio.onerror=null;
      audio.pause();audio.removeAttribute('src');audio=null;
    }
    if(utterance){utterance=null;speech?.cancel();}
    playing=paused=false;error='';playback();
  }
  // A delayed play() rejection belongs only to that attempt. It can arrive
  // after a pause, a second resume or a switch to a different measurement.
  let playAttempt=0;
  function playRecording(){
    const clip=audio,attempt=++playAttempt;
    clip.play().catch(()=>{
      if(audio===clip&&attempt===playAttempt&&!paused)clip.onerror?.();
    });
  }
  function pauseOrResume(){
    if(!playing)return;
    paused=!paused;
    if(audio){
      if(paused)audio.pause();else playRecording();
    }else if(paused)speech?.pause();
    else{
      // The recording may have failed while paused. Only this explicit
      // resume should start the device voice in that case.
      if(!utterance||Math.abs(utterance.rate-deviceSpeechRate())>.001)return listen(true);
      speech?.resume();
    }
    playback();
  }
  function listen(useDevice=false){
    stop();
    if(mode==='off')return;
    const token=sequence;
    const end=()=>{if(token===sequence)stop(true);};
    const fail=()=>{
      if(token!==sequence)return;
      stop();error=t('Audio is unavailable. Follow the arrows and the steps on screen.','आवाज़ नहीं चल पाई। चित्र में तीर देखकर नीचे लिखे तरीके से नापें।');playback();
    };
    const fallback=()=>{
      if(sequence!==token||utterance)return;
      if(audio){audio.onended=audio.onerror=null;audio.pause();audio=null;}
      if(paused)return;
      const voices=speech?.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith(lang))||[];
      const voice=voices.find(v=>/[-_]IN$/i.test(v.lang))||voices[0];
      if(!voice||!window.SpeechSynthesisUtterance)return fail();
      utterance=new SpeechSynthesisUtterance(fieldLesson()[lang==='hi'?2:1]);
      utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=deviceSpeechRate();
      utterance.onend=end;utterance.onerror=fail;
      speech.speak(utterance);
    };
    playing=true;playback();
    if(useDevice||!document.documentElement.hasAttribute('data-guide-audio')||
      (kitchenGuide(field)&&window.SpeechSynthesisUtterance&&speech?.getVoices().some(v=>v.localService&&v.lang.toLowerCase().startsWith(lang))))return fallback();
    audio=new Audio(new URL('voice/'+topic+'-'+lang+'.m4a',document.baseURI).href);
    audio.preload='auto';audio.playbackRate=rate;
    audio.onended=end;audio.onerror=fallback;
    playRecording();
  }

  function lesson(input){
    if(input.closest('#options .wall-fields'))return 'productGap';
    const form=input.closest('form,dialog'),id=input.id;
    // The shared route heading names both a duct and a pipe. Use the actual
    // service value, which also stays stable when the label is translated.
    const route=form?.querySelector('#routeKind')?.value;
    const object=route||input.dataset.object||input.closest('[data-object]')?.dataset.object||englishText(form?.querySelector('h2'));
    const attr=attributes.get(input);
    const aria=attr?.['aria-label']?.en||input.getAttribute('aria-label')||'';
    const label=englishText(input.labels?.[0])||aria||attr?.placeholder?.en||input.placeholder||'';
    if(input.closest('#kForm'))return kitchenGuide(input).topic;
    if(id==='productGap')return input.dataset.reference==='object'||input.closest('dialog')?.querySelector('.gap-moving')?'productSpacing':'productGap';
    if(id==='gapMm'&&!byId('gapObject').hidden&&byId('gapObject').getAttribute('aria-pressed')==='true')return 'spacing';
    if(id==='edgeDistance')return 'spacing';
    if(id==='startDistance'||input.dataset.corner)return 'offset';
    if(id.endsWith('sill')&&['slab','ceiling'].includes(input.dataset.sillRef||byId(id+'Ref')?.value))return 'spacing';
    if(id==='tap_pSpan'&&/window|door|opening/i.test(object))return 'opening';
    if(input.closest('#options')&&/minimum/i.test(aria))return 'finished';
    const ref=input.matches('.height-mm')?input.closest('label')?.parentElement.querySelector('.height-from')?.value:null;
    return lessonFor({id,label,object,ref,shape:form?.querySelector(route?'#routeSection':'#newShape')?.value,
      surface:form?.querySelector('#heightRef')?.value,name:input.name,path:form?.querySelector('#pipeMap')?'diagonal':''});
  }
  // Reuse the existing edge-to-edge recording, with the two exact faces
  // highlighted for this vertical clearance in both sizes of the guide.
  function kitchenGuide(input){
    const form=input?.closest('#kForm');
    if(!form||form.hidden)return;
    const {side,vertical,round,ref}=form.dataset;
    if(form.dataset.surface&&form.dataset.surface!=="wall")return planeLesson(input.id,form.dataset);
    return pointLesson(input.id,side,vertical,round==='true',ref);
  }
  function fieldLesson(){
    const guide=kitchenGuide(field);
    if(guide)return ['point',guide.en,guide.hi];
    if(topic==='spacing'&&field?.id.endsWith('sill')&&(field.dataset.sillRef||byId(field.id+'Ref')?.value)==='ceiling')return ['cutoutTop',
      'Measure straight down from the false ceiling to the top of the window opening.',
      'फॉल्स सीलिंग से खिड़की के ऊपरी किनारे तक सीधा नीचे नापें।'];
    if(topic==='spacing'&&field?.id.endsWith('sill'))return ['cutoutTop',
      'Measure straight down from the slab to the top of the window opening.',
      'पक्की छत से खिड़की के ऊपरी किनारे तक सीधा नीचे नापें।'];
    if(topic==='spacing'&&field?.id.endsWith('topDrop'))return ['cutoutTop',
      'Measure down from the slab to the top edge of the cutout. Enter 0 if they touch.',
      'छत से कटआउट के ऊपरी किनारे तक सीधा नीचे नापें। अगर दोनों सटे हों तो 0 डालें।'];
    return lessons[topic];
  }
  function render(){
    const [type,en,hi]=fieldLesson();
    const graphic=button('',()=>openHelp(topic),'lesson-picture');
    const guide=kitchenGuide(field);
    lastPointGuide=guide?guide.key:'';
    graphic.innerHTML=guide?.graphic||diagram(type);graphic.setAttribute('aria-label',t('Enlarge guide','बड़ा करके देखें'));
    const text=button('',()=>openHelp(topic),'lesson-copy');
    const [shortEn,shortHi]=type==='point'?[en,hi]:type==='cutoutTop'?(field.id.endsWith('sill')?
      (field.dataset.sillRef||byId(field.id+'Ref')?.value)==='ceiling'?['False ceiling to top of window','फॉल्स सीलिंग से खिड़की के ऊपर तक']:
      ['Slab to top of window','छत से खिड़की के ऊपर तक']:['Slab to top of cutout','छत से कटआउट के ऊपरी किनारे तक']):captions[topic]||[en,hi];
    text.append(el('span','guide-detail',t(en,hi)),el('span','guide-caption',t(shortEn,shortHi)));
    text.setAttribute('aria-label',t('Show steps. ','पूरा तरीका देखें। ')+t(en,hi));
    panel.replaceChildren(graphic,text,controls,status);panel.dataset.topic=topic;
    playback();
  }
  function activate(input,manual=false){
    if(input.closest('#inkDock')&&!manual&&mode!=='auto'){clear();return;}
    if(input.closest('#options .wall-fields')&&!manual&&mode!=='auto')return;
    if(!input.isConnected||input.disabled||input.readOnly||!input.getClientRects().length)return;
    const next=lesson(input),change=field!==input||topic!==next;
    if(!change&&!manual){
      const guide=kitchenGuide(input);
      if(!guide||lastPointGuide===guide.key)return;
    }
    stop();field=input;topic=next;
    const dlg=input.closest('dialog');
    const slot=dlg?.querySelector('.form-heading,h2');
    if(slot)slot.after(panel);
    else if(dlg)dlg.prepend(panel);
    else{
      const container=input.closest('#inkDock,#tapSizes,#placeFields,form,#options')||input.parentElement;
      if(container.matches('#options .wall-fields'))container.append(panel);
      else if(container.id==='tapSizes')container.after(panel);else if(container.closest('.plan-setting'))container.before(panel);else container.prepend(panel);
    }
    render();
    if(manual||mode==='auto'&&ready)listen();
  }
  function clear(){
    stop();panel.remove();field=null;
  }
  const progress=el('small','lesson-download');
  progress.setAttribute('role','status');
  let totals;
  const showProgress=()=>{
    if(!totals)return;
    const {en,hi}=totals;
    progress.textContent=t('Offline audio','बिना इंटरनेट के आवाज़')+' · EN '+en.done+'/'+en.total+' · हिन्दी '+hi.done+'/'+hi.total+
      (en.done+hi.done<en.total+hi.total?t(' · Downloads resume online',' · इंटरनेट मिलने पर बाकी डाउनलोड होगा'):' ✓');
  };
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data?.type!=='guide-progress')return;
    totals=e.data;showProgress();
  });
  function openHelp(name){
    if(!lessons[name])return;
    // Enlarging the picture shouldn't interrupt the instructions in progress.
    if(name!==topic||!field)stop();
    topic=name;
    const previous=field;
    const paint=()=>{
      viewer.replaceChildren();
      const top=el('div','lesson-top');
      const title=el('h2','',['start','finish','plan','quote','cad'].includes(topic)?t('Quick guide','कैसे करें?'):t('How to measure','कैसे नापें?'));
      title.id='lessonTitle';viewer.setAttribute('aria-labelledby',title.id);
      top.append(title,button(t('Done','हो गया'),()=>viewer.close(),'lesson-done'));
      viewer.append(top);
      if(document.documentElement.hasAttribute('data-guide-audio')){
        showProgress();viewer.append(progress);
      }
      for(const [name,opts,value] of [
        [t('Language','भाषा'),[['en','English'],['hi','हिन्दी']],lang],
        [t('When to play','कब सुनना है?'),[['tap',t('Tap to listen','टैप करने पर')],['auto',t('On each field','हर नाप पर')],['off',t('Off','बंद')]],mode]]){
        const group=el('div','lesson-choices');
        group.setAttribute('role','group');group.setAttribute('aria-label',name);
        for(const [id,caption] of opts){
          const opt=button(caption,()=>{
            stop();
            if(id==='en'||id==='hi')lang=id;else mode=id;
            savePreference();
            language();paint();
            if(mode==='auto')listen();
          });
          opt.dataset.pref=id;opt.setAttribute('aria-pressed',String(id===value));group.append(opt);
        }
        viewer.append(el('strong','',name),group);
      }
      const [type,en,hi]=fieldLesson(),picture=el('div','lesson-big');
      picture.innerHTML=kitchenGuide(field)?.graphic||diagram(type);
      viewer.append(picture,el('p','',t(en,hi)),controls,status);
      playback();
    };
    viewer.onclose=()=>{
      if(!previous?.isConnected||!previous.getClientRects().length)return clear();
      field=previous;
      const next=lesson(field);
      if(topic!==next)stop();
      topic=next;render();
    };
    paint();viewer.showModal();playback();
  }
  function mainLesson(){
    return document.body.classList.contains('planning')?'plan':document.body.classList.contains('closed-plan')?'finish':'start';
  }
  settings.onclick=()=>openHelp(mainLesson());
  function fieldButton(input){
    if(input.closest('#options .wall-fields')){
      if(!input.readOnly)help(input.closest('.frame-position').querySelector('.wall-title'),'productGap');
      return;
    }
    const label=input.parentElement;
    if(!label?.matches('label')||label.querySelector('.field-listen')||input.closest('#tapSizes,.gap-entry')||input.readOnly)return;
    const b=button('',()=>activate(input,true),'field-listen');
    b.innerHTML=icon;
    b.setAttribute('aria-label',t('Listen to this measurement','इस नाप का तरीका सुनें'));
    label.classList.add('guided-label');
    label.append(b);
  }
  function help(node,name){
    if(!node||node.querySelector('.action-guide'))return;
    const b=button('',()=>{openHelp(name);listen();},'action-guide');
    b.dataset.topic=name;b.innerHTML=icon;
    b.setAttribute('aria-label',t('Listen to instructions','तरीका सुनें'));
    node.append(b);
  }
  function localize(node){
    if(node.nodeType!==3||!node.parentElement||!node.data.trim()||node.parentElement.closest(skip))return;
    const en=original(node),hi=lang==='hi'?hindi(en):en;
    if(node.data===hi)return;
    const p=node.parentElement;
    if(p.tagName==='OPTION'&&!p.hasAttribute('value'))p.value=en;
    source.set(node,{en,hi});node.data=hi;
  }
  function translate(root){
    if(root.nodeType===3)return localize(root);
    if(root.nodeType!==1||root.closest(skip))return;
    const tree=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    for(let n=tree.nextNode();n;n=tree.nextNode())localize(n);
    for(const node of [root,...root.querySelectorAll('[placeholder],[aria-label],[title]')]){
      if(node.closest(skip))continue;
      for(const attr of ['placeholder','aria-label','title']){
        const val=node.getAttribute(attr);if(!val)continue;
        const saved=attributes.get(node)||{};
        const en=saved[attr]?.hi===val?saved[attr].en:val,next=lang==='hi'?hindi(en):en;
        if(next===val)continue;
        saved[attr]={en,hi:next};attributes.set(node,saved);node.setAttribute(attr,next);
      }
    }
  }
  function language(){
    document.documentElement.lang=lang;
    document.documentElement.dataset.voiceMode=mode;
    settings.innerHTML=icon+'<span>'+t('EN / हिन्दी','हिन्दी / EN')+'</span>';
    settings.setAttribute('aria-label',t('Language and voice guide · हिन्दी','भाषा और आवाज़ · English'));
    settings.title=settings.getAttribute('aria-label');
    translate(document.body);
    for(const b of document.querySelectorAll('.field-listen,.action-guide'))b.setAttribute('aria-label',t('Listen to instructions','तरीका सुनें'));
  }
  const announce=(input,manual=false)=>{
    if(!input?.matches(measureFields)||input.closest('#proposal,#workspace')||viewer.open)return;
    activate(input,manual);
  };
  document.addEventListener('point-guide',e=>{
    if(viewer.open)return;
    if(e.target.hidden){if(e.target.contains(field))clear();return;}
    if(e.target.contains(field)&&field===e.detail){
      stop();topic=lesson(field);render();
      if(mode==='auto'&&ready)listen();
    }else activate(e.detail);
  });
  document.addEventListener('focusin',e=>{
    if(!viewer.open)announce(e.target);
  });
  document.addEventListener('input',e=>{
    if(!e.target.matches('select'))return;
    const target=e.target;
    queueMicrotask(()=>{
      if(viewer.open||!target.isConnected)return;
      if(target.matches('.height-from,.height-beam'))announce(target.closest('label').parentElement.querySelector('.height-mm'));
      else if(target.id==='heightRef')announce(byId('slab'));
      else if(target.id==='newShape')announce(byId('newWidth'));
      else if(field?.isConnected)announce(field);
    });
  });
  document.addEventListener('close',e=>{if(e.target!==viewer&&e.target.contains(panel))clear();},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  // Keep the guide in place through touch release. Removing it on pointerdown
  // can move a different button (e.g. To wall) under the finger before click.
  document.addEventListener('click',e=>{
    if(!viewer.open&&field&&!field.closest('dialog')&&!panel.contains(e.target)&&!e.target.closest('.field-listen')&&!e.target.matches(measureFields))clear();
  },true);
  const observer=new MutationObserver(records=>{
    const changed=new Set();
    for(const record of records){
      if(record.target.parentElement?.closest('[data-guide]')||record.target.matches?.('[data-guide]'))continue;
      for(const n of record.addedNodes)if(n.nodeType===1||n.nodeType===3)changed.add(n);
      if(record.type==='characterData'||record.type==='attributes')changed.add(record.target);
    }
    for(const n of changed){
      if(!n.isConnected)continue;
      if(n instanceof SVGElement){
        if(lang==='hi'&&(n.textContent||n.hasAttribute('aria-label')))translate(n);
        continue;
      }
      attachUnits(n);
      if(n.nodeType===1&&!n.closest('[data-guide]')){
        if(n.matches(measureFields))fieldButton(n);
        for(const input of n.querySelectorAll(measureFields))fieldButton(input);
      }
      if(lang==='hi')translate(n);
    }
    if(field&&(!field.isConnected||!panel.isConnected||!field.getClientRects().length)&&!viewer.open)clear();
    if(!changed.size)return;
    if(byId('proposal')?.open)help(byId('proposal').querySelector('h2'),'quote');
    const row=document.querySelector('.post-downloads');
    if(row)help(row,'cad');
  });
  attachUnits(document.body);
  for(const input of document.querySelectorAll(measureFields))fieldButton(input);
  help(byId('handoffSheet').querySelector('.panelhead'),'finish');
  help(byId('startHint'),'start');
  help(byId('handoffSheet').querySelector('.cad-actions'),'cad');
  language();ready=true;
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['open','placeholder','aria-label']});
}
