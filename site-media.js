import {kitchenViews,pointCode,pointIssue,pointBounds,pointPosition,planeEntries} from './kitchen.js';
import {drawElevation,drawSurface} from './kitchen-ui.js';
import {arcFrame} from './curves.js';
import {account} from './cloud-store.js';
import {along,catalogue,footprint,gapTypes,sizeText,levels} from './model.js';
import {rowsFor,mediaReader,mergeMedia,saveLocal,createOutbox,download,maxBytes,partSize} from './media-store.js';

const $=id=>document.getElementById(id);
const t=(en,hi)=>globalThis.document?.documentElement.lang==='hi'?hi:en;
const el=(tag,value='')=>{const node=document.createElement(tag);node.textContent=value;return node;};
const mm=value=>Number.isFinite(value)?Number(value.toFixed(1))+' mm':'';
const room={key:'room',label:'Room overview',position:'',fingerprint:''};
const targetKey=f=>'object:'+f.uid;

function pointTarget(p,at,face){
  let position;
  if(face){
    const {left,bottom,width,height}=pointBounds(p,face.wallLength,face.wallHeight);
    position=[['Left','बाएँ',left],['Right','दाएँ',face.wallLength-left-width],
      ['Floor','फ़र्श',bottom],['Top','ऊपर',face.wallHeight-bottom-height]]
      .map(([en,hi,v])=>t(en,hi)+' '+mm(v)).join(' · ');
  }else position='W'+(p.first+1)+' · '+mm(p.gap)+' / W'+(p.second+1)+' · '+mm(p.offset);
  position+=' · '+(p.diameter?'Ø '+mm(p.diameter):mm(p.width)+' × '+mm(p.height));
  const label=(pointCode(p)+' · '+(face?'W'+(p.wall+1):p.surface==='floor'?t('Floor','फ़र्श'):t('Ceiling','छत'))+' · '+p.label).slice(0,160);
  const {uid,...measurements}=p;
  let hash=2166136261;
  for(const c of JSON.stringify([measurements,at]))hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return {point:p,face,at,label,position,points:[at],fingerprint:String(hash>>>0),
    get key(){return p.uid?'ept:'+p.uid:'new:ept:'+p.id;}};
}
export function targets({objects,walls,slab,details}){
  const counts=new Map();
  const items=objects.map(f=>{
    const number=(counts.get(f.kind)||0)+1;
    counts.set(f.kind,number);
    const wall=walls[f.wall],opening=gapTypes.has(f.kind);
    const label=((catalogue[f.kind]?.label||f.kind)+' '+number+(f.name?' · '+f.name:'')).slice(0,160);
    const points=opening?[along(wall,f.run),along(wall,f.run+f.span)]:footprint(wall,f);
    const position=['W'+(f.wall+1),Number.isFinite(f.run)?mm(f.run)+' along':'',
      !opening&&Number.isFinite(f.gap)?mm(f.gap)+' gap':'',sizeText(f),levels(f,slab,objects)].filter(Boolean).join(' · ').slice(0,600);
    const text=JSON.stringify([f.kind,points,position]);
    let hash=2166136261;
    for(const ch of text)hash=Math.imul(hash^ch.charCodeAt(0),16777619);
    return {f,label,points,position,fingerprint:String(hash>>>0),get key(){return f.uid?targetKey(f):'new:'+f.kind+':'+number;}};
  }).sort((a,b)=>Number(b.f.kind==='Beam')-Number(a.f.kind==='Beam'));
  if(details?.ept?.length){
    for(const face of kitchenViews(walls,objects,details))for(const p of face.points){
      if(!pointIssue(p,face))items.push(pointTarget(p,pointPosition(p,face,walls[p.wall]),face));
    }
    for(const row of planeEntries(walls,details))if(!row.issue)items.push(pointTarget(row.point,row.center));
  }
  return items;
}
// Room videos have no object geometry. Version their capture check in the
// existing fingerprint so other devices can distinguish legacy uploads
// without downloading every recording when the survey summary opens.
const videoProof='video:frame-v1';
function videoState(row,checks){
  return checks.get(row.id)??(row.fingerprint===videoProof?true:undefined);
}
export function checklist(items,rows,checks=new Map()){
  const missing=items.filter(item=>!rows.some(r=>r.kind==='photo'&&r.target===item.key&&r.fingerprint===item.fingerprint));
  const videos=rows.filter(r=>r.kind==='video'&&r.target===room.key);
  return {missing,done:items.length-missing.length,video:videos.some(r=>videoState(r,checks)===true),
    unverified:videos.some(r=>videoState(r,checks)===undefined)};
}
function showMap({walls,pose},items,selected){
  const svg=$('siteMap');
  svg.replaceChildren();
  const turn=pose.rotation*Math.PI/180;
  const transform=({x,y})=>({x:(x*Math.cos(turn)-y*Math.sin(turn))*(pose.flipX?-1:1),
    y:(x*Math.sin(turn)+y*Math.cos(turn))*(pose.flipY?-1:1)});
  const outline=walls.flatMap(w=>{
    if(!w.rise)return [w.start,w.end];
    const c=arcFrame(w),a=Math.atan2(w.start.y-c.y,w.start.x-c.x);
    const sweep=-Math.sign(w.rise)*2*Math.asin(Math.min(1,w.length/(2*c.radius)));
    return Array.from({length:25},(_,i)=>({x:c.x+c.radius*Math.cos(a+sweep*i/24),y:c.y+c.radius*Math.sin(a+sweep*i/24)}));
  }).map(transform);
  if(!outline.length)return;
  const x=outline.map(p=>p.x),y=outline.map(p=>p.y);
  const left=Math.min(...x),top=Math.min(...y),width=Math.max(...x)-left,height=Math.max(...y)-top;
  const pad=Math.max(width,height)/9;
  svg.setAttribute('viewBox',[left-pad,top-pad,width+pad*2,height+pad*2].join(' '));
  function shape(points,color,weight,fill='none'){
    const node=document.createElementNS(svg.namespaceURI,'polyline');
    node.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));
    node.setAttribute('stroke',color);node.setAttribute('stroke-width',weight);
    node.setAttribute('stroke-linecap','round');node.setAttribute('stroke-linejoin','round');
    node.setAttribute('fill',fill);svg.append(node);
  }
  shape(outline,'#33584e',pad*.18);
  for(const item of items){
    if(item.point){
      const dot=document.createElementNS(svg.namespaceURI,'circle'),pos=transform(item.at);
      dot.setAttribute('cx',pos.x);dot.setAttribute('cy',pos.y);dot.setAttribute('r',pad*(item===selected ? .32 : .12));
      dot.setAttribute('fill',item===selected?'#b64e08':'#63867a');svg.append(dot);
    }else if(item!==selected)shape(item.points.map(transform),'#94b0a6',pad*.12,'#dcebe6');
  }
  if(selected.points)shape(selected.points.map(transform),'#aa440c',pad*.34,'#f6bb73');
}
const types={video:['video/mp4','video/quicktime','video/webm'],audio:['audio/mp4','audio/webm','audio/wav','audio/ogg','audio/mpeg','audio/aac']};
// Skip payloads rather than loading a 250 MB recording into memory. A player
// can decode the first frame of a fast-start MP4 even when its tail is missing.
export async function videoContainer(blob){
  if(blob.type==='video/webm'){
    const header=new DataView(await blob.slice(0,4).arrayBuffer());
    return header.byteLength===4&&header.getUint32(0)===0x1a45dfa3;
  }
  let pos=0,moov=false,mdat=false;
  for(let i=0;i<4096&&pos<blob.size;i++){
    const view=new DataView(await blob.slice(pos,pos+16).arrayBuffer());
    if(view.byteLength<8)return false;
    let size=view.getUint32(0),header=8;
    const type=view.getUint32(4);
    if(size===1){
      if(view.byteLength<16||view.getUint32(8)!==0)return false;
      header=16;size=view.getUint32(12);
    }else if(!size)size=blob.size-pos;
    if(size<header||size>blob.size-pos)return false;
    if(type===0x6d6f6f76&&size>header)moov=true; // moov
    if(type===0x6d646174&&size>header)mdat=true; // mdat
    pos+=size;
  }
  return pos===blob.size&&moov&&mdat;
}
async function checkVideo(blob){
  if(!await videoContainer(blob))throw Error(t('Incomplete or invalid video. Choose the full recording.','वीडियो अधूरा या खराब है। पूरी रिकॉर्डिंग चुनें।'));
  const video=el('video'),url=URL.createObjectURL(blob);
  let timer;
  try{
    video.muted=true;video.playsInline=true;video.preload='auto';
    await new Promise((resolve,reject)=>{
      const fail=()=>reject(Error(t('Cannot play this video. Try another recording or export it as MP4 (H.264).','वीडियो नहीं खुला। दूसरी रिकॉर्डिंग या MP4 (H.264) चुनें।')));
      timer=setTimeout(fail,12000);
      video.onerror=fail;
      // Browser-recorded WebM streams may have indefinite duration.
      video.onloadeddata=()=>video.videoWidth&&video.videoHeight&&video.duration!==0?resolve():fail();
      video.src=url;
    });
  }finally{
    clearTimeout(timer);video.onerror=video.onloadeddata=null;
    video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
  }
}
export async function prepareFile(file){
  if(!file.size||file.size>maxBytes)throw Error(t('Choose a non-empty file up to 250 MB.','250 MB तक की फ़ाइल चुनें।'));
  const raw=file.type.split(';')[0].toLowerCase();
  const mime=({'audio/x-m4a':'audio/mp4','audio/x-wav':'audio/wav','video/x-m4v':'video/mp4'})[raw]||raw;
  for(const [kind,list] of Object.entries(types))if(list.includes(mime)){
    const blob=file.slice(0,file.size,mime);
    if(kind==='video')await checkVideo(blob);
    return {kind,mime,blob};
  }
  if(!/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(mime))throw Error(t('Choose a photo, MP4, MOV, WebM or audio file.','फोटो, MP4, MOV, WebM या ऑडियो चुनें।'));
  // Bake in device orientation and omit EXIF / GPS from designer copies.
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;
    await img.decode();
    const canvas=el('canvas'),scale=Math.min(1,2400/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
    if(!blob)throw Error();
    return {kind:'photo',mime:blob.type,blob};
  }catch{throw Error(t('Cannot read this photo. Choose a smaller JPEG or PNG.','फोटो नहीं खुली। छोटी JPEG या PNG चुनें।'));}
  finally{URL.revokeObjectURL(url);}
}

export function siteMedia(ctx){
  const {owner,remote}=ctx,dialog=$('siteMedia'),picker=$('siteTarget');
  let role=owner?ctx.cachedRole():'surveyor',planReview=false,data,items=[],rows=[],selected,loading=false,offline=false;
  // Only the initial, untouched dialog may choose the next missing photo.
  let suggest=false;
  const pin=()=>{suggest=false;};
  let busy=false,recorder,micRequest,stopTimer,token=0,summaryToken=0,review=false;
  const urls=new Set(),status=new Map();
  const access=()=>!owner||account()===owner;
  const canCapture=()=>access()&&!review&&['admin','surveyor'].includes(role);
  const previewLabel=()=>t('View 3D without photos or video','बिना फोटो या वीडियो के 3D देखें');
  const report=msg=>{$('siteError').hidden=!msg;$('siteError').textContent=msg;};
  function release(){
    for(const url of urls)URL.revokeObjectURL(url);
    urls.clear();
  }
  const videoChecks=new Map();
  // Older device recordings predate validation. Leave their originals
  // available for recovery, but do not tick off a failed recording.
  async function deviceRows(owner,id){
    const files=await rowsFor(owner,id);
    for(const row of files)if(row.kind==='video'&&videoState(row,videoChecks)===undefined){
      try{await checkVideo(row.blob);videoChecks.set(row.id,true);}catch{videoChecks.set(row.id,false);}
    }
    return files;
  }
  const reader=mediaReader(owner,id=>{
    if(!navigator.onLine||!remote()||!access())throw Error();
    return remote().list(id);
  },deviceRows);
  function read(id,update){
    return reader.read(id,(...args)=>{if(access())update(...args);});
  }
  function progressText(){
    const pending=rows.filter(r=>r.owner);
    if(!owner)return t('On this device only · sign in and copy room to share','सिर्फ़ इस डिवाइस पर · शेयर के लिए साइन इन कर कमरा कॉपी करें');
    if(loading)return t('Checking uploads…','अपलोड जाँच रहे हैं…');
    if(offline)return t('Cloud unavailable · showing device files','क्लाउड उपलब्ध नहीं · डिवाइस की फ़ाइलें');
    if(pending.length)return pending.length+t(' saved on device · waiting for upload',' डिवाइस पर सुरक्षित · अपलोड बाकी');
    return rows.length+t(' shared with room',' कमरे में शेयर की गईं');
  }
  function controls(){
    for(const id of ['siteClose','sitePreview','siteNext','siteTarget','siteCamera','sitePick','siteRecordVideo','siteSaveNote','siteWrite','siteSwitch','siteRefresh','siteEditPoint'])
      $(id).disabled=busy;
    $('siteVoice').disabled=busy&&!recorder&&!micRequest;
    $('siteState').textContent=micRequest?t('Allow microphone access','माइक की अनुमति दें'):busy?recorder?t('Recording…','रिकॉर्डिंग जारी…'):t('Saving to device…','सेव हो रहा है…'):progressText();
    $('siteRefresh').hidden=!owner;
    $('siteRefresh').textContent=offline||rows.some(r=>r.owner)?t('Retry','फिर कोशिश करें'):t('Refresh','रीफ़्रेश');
  }
  function changed(row,state){
    if(!access())return;
    if(state==='sent'){
      reader.sent(row);
      remote()?.countFiles();
      if(!dialog.open&&$('handoffSheet').open)summary();
    }
    if(!dialog.open||data?.id!==row.room_id)return;
    status.set(row.id,state);
    rows=mergeMedia(rows,[row]);
    controls();
    const tag=$('siteFiles').querySelector('[data-id="'+row.id+'"]');
    if(tag)tag.textContent=storageText(row);
  }
  const sync=createOutbox(owner,remote,changed);
  async function online(){
    if(!owner||!remote()||!access())return;
    remote().countFiles();sync();
    try{role=await remote().role();}catch{return;}
    $('siteOpen').querySelector('span').textContent=role==='designer'?t('Review site','साइट देखें'):t('Site photos','साइट फोटो');
    if(dialog.open&&!busy)await refresh();
  }
  window.addEventListener('online',online);
  window.addEventListener('offline',()=>{offline=true;controls();});
  window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});
  async function summary(){
    const seq=++summaryToken,info=ctx.context(),card=$('siteChecklist');
    card.hidden=ctx.skip()||!info.walls.length||!info.id;
    if(card.hidden)return;
    const all=targets(info);
    $('siteCounts').textContent='';
    $('siteStart').textContent=t('Site photos','साइट फोटो');
    $('siteVideo').textContent=t('Room video','कमरे का वीडियो');
    $('sitePreviewSurvey').textContent=previewLabel();
    $('sitePrompt').textContent=t('Site photos & video (optional)','साइट फोटो और वीडियो (वैकल्पिक)');
    try{await read(info.id,(files,checking,failed)=>{
      if(seq!==summaryToken)return;
      const {done,missing,video,unverified}=checklist(all,files,videoChecks);
      const review=role==='designer';
      if(review)$('sitePrompt').textContent=t('Designer review','डिज़ाइनर समीक्षा');
      else if(missing.length)$('sitePrompt').textContent=t('Optional photo · ','फोटो वैकल्पिक है · ')+missing[0].label;
      $('siteCounts').textContent=(all.length?done+'/'+all.length+t(' objects photographed',' की फोटो ली')+' · ':'')+(video?t('Video added','वीडियो जुड़ा'):unverified?t('Open room video to check','वीडियो खोलकर जाँचें'):t('No video yet','वीडियो बाकी'))+
        (checking?' …':failed?t(' · Offline',' · ऑफ़लाइन'):files.some(r=>r.owner)?t(' · Upload pending',' · अपलोड बाकी'):'');
      $('siteStart').textContent=review||!missing.length?t('View files','फ़ाइलें देखें'):t('Add photo','फोटो लें');
    });}catch{$('siteCounts').textContent=t('Check device storage','डिवाइस स्टोरेज जाँचें');}
  }
  function storageText(row){
    if(!owner)return t('Saved on device','डिवाइस पर सुरक्षित');
    if(!row.owner)return t('Uploaded','अपलोड हुआ');
    if(status.get(row.id)==='sending')return Math.floor((row.hashes?.length||0)/Math.ceil(row.bytes/partSize)*100)+'%';
    return t('Saved on device · pending','डिवाइस पर सुरक्षित · अपलोड बाकी');
  }
  function showFile(row,container){
    const tag=el('small',storageText(row));
    tag.dataset.id=row.id;
    const title=el('strong',({audio:t('Voice note','आवाज़'),note:t('Note','नोट'),photo:t('Photo','फोटो'),video:t('Room video','कमरे का वीडियो')})[row.kind]);
    container.append(title,tag,el('small',new Date(row.captured_at).toLocaleString()));
    const warning=el('p');
    function videoStatus(updatePicker=true){
      const state=videoState(row,videoChecks);
      warning.hidden=state===true;
      warning.textContent=state===undefined?t('Open to check this recording.','वीडियो खोलकर जाँचें।'):
        t('Video not counted. Choose a playable recording.','वीडियो नहीं गिना गया। चलने वाला वीडियो चुनें।');
      if(!updatePicker)return;
      const option=Array.from(picker.options).find(o=>o.value===room.key);
      if(option)option.text=(checklist(items,rows,videoChecks).video?'✓ ':'')+option.text.replace(/^✓ /,'');
    }
    if(row.kind==='video'){container.append(warning);videoStatus(false);}
    if(row.target!==room.key&&(row.label!==selected.label||row.fingerprint!==selected.fingerprint))
      container.append(el('p',t('Check original position · ','पुरानी जगह जाँचें · ')+row.label+' · '+row.position));
    if(row.note)container.append(el('p',row.note));
    if(owner&&!row.owner&&Object.hasOwn(row,'delete_after')){
      const status=el('small',row.deleting_at?t('Removal in progress','हटाया जा रहा है'):
        row.legal_hold?t('Retention hold','फ़ाइल सुरक्षित रखी गई है'):
        row.delete_after?t('Removal scheduled · ','हटाने की तारीख · ')+new Date(row.delete_after).toLocaleDateString():'');
      container.append(status);
      if(role==='admin'&&!row.legal_hold&&!row.deleting_at){
        const schedule=el('button',row.delete_after?t('Cancel removal','हटाना रद्द करें'):t('Schedule removal','हटाने की तारीख तय करें'));
        schedule.type='button';
        schedule.onclick=async()=>{
          if(!access()||busy||!navigator.onLine)return report(t('Reconnect to manage files.','फ़ाइल प्रबंधन के लिए ऑनलाइन आएँ।'));
          if(!row.delete_after&&!confirm(t('Schedule this file for removal in 7 days? You can cancel before collection.',
            'इस फ़ाइल को 7 दिन बाद हटाने के लिए तय करें? इससे पहले रद्द कर सकते हैं।')))return;
          schedule.disabled=true;
          try{
            const result=await remote().scheduleRemoval(row,row.delete_after?null:new Date(Date.now()+7*86400000).toISOString());
            if(dialog.open&&container.isConnected){row.delete_after=result.delete_after;render();}
          }catch{report(t('Could not change retention. Refresh and check permissions.','फ़ाइल नहीं बदली। रीफ़्रेश कर अनुमति जाँचें।'));}
          finally{schedule.disabled=false;}
        };
        container.append(schedule);
      }
    }
    if(!row.bytes)return;
    const button=el('button',t('Open','खोलें')+' · '+Math.max(.01,row.bytes/1048576).toFixed(2)+' MB');
    container.append(button);
    async function play(){
      button.disabled=true;
      try{
        const blob=row.blob||await download(row,remote(),pct=>button.textContent=pct+'%');
        if(!container.isConnected||!dialog.open||!access())return;
        if(row.kind==='video'&&videoState(row,videoChecks)===undefined){
          try{await checkVideo(blob);videoChecks.set(row.id,true);}catch{videoChecks.set(row.id,false);}
          if(!container.isConnected||!dialog.open||!access())return;
          videoStatus();
        }
        const url=URL.createObjectURL(blob);urls.add(url);
        const media=el(row.kind==='photo'?'img':row.kind);
        if(row.kind==='photo'){
          media.alt=row.label;
          media.onclick=()=>{media.classList.toggle('large');};
        }else{media.controls=true;media.playsInline=true;media.preload='metadata';}
        const link=el('a',t('Save file','फ़ाइल सेव करें'));
        link.href=url;link.download=row.label+'-'+row.id.slice(0,6)+'.'+(row.mime==='video/quicktime'?'mov':row.mime.split('/')[1]);
        media.onerror=()=>{
          if(!container.isConnected||!urls.has(url))return;
          link.textContent=t('Cannot preview · save file','प्रिव्यू उपलब्ध नहीं · सेव करें');
          if(row.kind==='video'){videoChecks.set(row.id,false);videoStatus();}
        };
        media.src=url;
        button.replaceWith(media,link);
      }catch{button.disabled=false;button.textContent=t('Retry download','फिर डाउनलोड करें');}
    }
    button.onclick=play;
    if(row.kind==='photo'||row.blob)void play();
  }
  const archive={key:'archive',label:'Earlier objects',position:''};
  function options(){
    const keys=new Set([...items,room].map(i=>i.key));
    const choices=[...items,room];
    if(selected===archive||rows.some(r=>!keys.has(r.target)))choices.push(archive);
    return choices;
  }
  function filesFor(item){
    return rows.filter(r=>item===archive?r.target!==room.key&&!items.some(i=>i.key===r.target):r.target===item.key);
  }
  function render(){
    release();
    const capture=canCapture()&&selected!==archive;
    $('siteMode').textContent=data.name+' · '+(review||role==='designer'?t('Designer review','डिज़ाइनर समीक्षा'):t('Site survey','साइट सर्वे'));
    $('siteSwitch').hidden=planReview||!!owner&&role!=='admin';
    $('siteSwitch').textContent=review?t('Survey','सर्वे'):t('Designer view','डिज़ाइनर व्यू');
    $('siteCapture').hidden=!capture;
    $('siteNext').hidden=!items.length;
    $('siteNext').textContent=t('Next →','अगला →');
    const {missing,done,video}=checklist(items,rows,videoChecks);
    if(items.length)$('siteMode').textContent+=' · '+done+'/'+items.length;
    picker.replaceChildren(...options().map(item=>{
      const n=filesFor(item).length;
      const done=item===room?video:items.includes(item)&&!missing.includes(item);
      return new Option((done?'✓ ':'')+item.label+(n?' ('+n+')':''),item.key);
    }));
    picker.value=selected.key;
    $('siteAsk').textContent=selected===archive?t('Objects no longer on this plan','पुराने ऑब्जेक्ट'):!capture?selected.label:
      selected===room?t('Record a slow walk around the room','पूरे कमरे का धीरे-धीरे वीडियो लें'):
      (missing.includes(selected)?t('Photograph ','फोटो लें · '):'✓ ')+selected.label;
    const f=selected.f;
    $('sitePosition').textContent=f&&capture?
      ['W'+(f.wall+1),!gapTypes.has(f.kind)&&Number.isFinite(f.gap)?mm(f.gap)+t(' gap',' दूरी'):'',
        sizeText(f),Number.isFinite(f.drop)?mm(f.drop)+t(' drop',' ड्रॉप'):''].filter(Boolean).join(' · '):selected.position;
    $('siteListen').hidden=!window.speechSynthesis||!capture;
    $('siteListen').textContent=t('Listen','सुनें');
    $('siteEditPoint').hidden=!capture||!selected.point||$('kitchenSheet').open||$('handoffSheet').open||!ctx.editPoint;
    $('siteEditPoint').textContent=t('Edit point','नाप बदलें');
    $('siteCamera').textContent=t('Take photo','फोटो लें');
    $('siteRecordVideo').textContent=t('Room video','वीडियो लें');
    $('siteRecordVideo').classList.toggle('primary',selected===room);
    $('siteCamera').classList.toggle('primary',selected!==room);
    $('sitePick').textContent=t('Choose files','फ़ाइल चुनें');
    $('siteVoice').textContent=t('Voice note','बोलकर बताएँ');
    $('siteWrite').textContent=t('Write note','नोट लिखें');
    $('siteSaveNote').textContent=t('Save note','नोट सेव करें');
    $('siteNote').placeholder=t('What is different on site?','साइट पर क्या अलग है?');
    $('siteHint').textContent=selected===room?t('All room videos go here · up to 250 MB each.','कमरे के सभी वीडियो यहाँ · हर वीडियो 250 MB तक।'):
      t('Different on site? Leave a note here. Videos go to Room overview.','जगह अलग है? यहाँ बताएं। वीडियो पूरे कमरे में सेव होगा।');
    showMap(data,items,selected);
    const drawing=$('sitePointView'),p=selected.point;
    drawing.hidden=!p;drawing.replaceChildren();
    dialog.classList.toggle('point-review',!!p);
    if(selected.face)drawElevation(drawing,selected.face,selected.face.points,mm,null,p);
    else if(p)drawSurface(drawing,data.walls,planeEntries(data.walls,data.details,p.surface),mm,[p.first,p.second],p);
    const gallery=$('siteFiles'),files=filesFor(selected);
    gallery.replaceChildren();
    if(!files.length)gallery.append(el('small',loading?t('Loading…','खुल रहा है…'):t('No files here yet','अभी कोई फ़ाइल नहीं है')));
    for(const row of files){
      const card=el('article');gallery.append(card);showFile(row,card);
    }
    controls();
  }
  function resetNote(){
    $('siteNoteBox').hidden=true;$('siteNote').value='';
  }
  function change(item){
    pin();
    if($('siteNote').value.trim()&&!confirm(t('Discard unsaved note?','बिना सेव किया नोट हटाएँ?'))){picker.value=selected.key;return;}
    resetNote();selected=item;report('');render();$('siteBody').scrollTop=0;
  }
  async function refresh(){
    const seq=++token;
    try{
      await read(data.id,(files,checking,failed)=>{
        if(token!==seq||!dialog.open||busy)return;
        rows=checking?mergeMedia(rows,files):files;loading=checking;offline=failed;
        if(suggest&&!checking){
          pin();
          const missing=checklist(items,rows,videoChecks).missing;
          selected=review?items.find(i=>filesFor(i).length)||room:missing[0]||items[0]||room;
        }
        if(!options().includes(selected))selected=room;
        render();
      });
    }catch{
      if(token!==seq||!dialog.open||busy)return;
      loading=false;controls();report(t('Device storage unavailable. Check browser settings.','स्टोरेज नहीं खुला। ब्राउज़र सेटिंग जाँचें।'));
    }
  }
  async function open(start,point){
    data=ctx.context();
    if(!data.id||!access())return;
    planReview=start==='review';
    items=targets(data);rows=[];review=planReview||role==='designer';
    // The list puts beams first. Match the saved feature itself so a delayed
    // media refresh cannot silently retarget the photo to another object.
    const feature=start==='object'&&ctx.selectedObject();
    const target=point?items.find(item=>item.point===point):feature&&items.find(item=>item.f===feature);
    if((point||start==='object')&&!target)return;
    suggest=start==='first'||planReview;
    selected=start==='room'?room:target||items[0]||room;
    loading=true;offline=false;status.clear();resetNote();report('');
    $('siteTitle').textContent=t('Site photos & video','साइट फोटो और वीडियो');
    $('sitePreview').textContent=previewLabel();
    $('siteClose').textContent=t('Done','हो गया');
    dialog.showModal();$('siteBody').scrollTop=0;
    render();
    await refresh();
    sync();
  }
  function next(){
    const list=[...items,room],i=list.indexOf(selected);
    const ordered=[...list.slice(i+1),...list.slice(0,i)];
    const {missing,video}=checklist(items,rows,videoChecks);
    const priority=canCapture()?ordered.find(item=>missing.includes(item))||(!video&&selected!==room?room:null):ordered.find(item=>filesFor(item).length);
    change(priority||ordered[0]||room);
  }
  // Pin before a native picker or microphone permission prompt can yield.
  for(const id of ['siteTarget','siteNext','siteSwitch','siteWrite','siteCamera','sitePick','siteRecordVideo','siteVoice','siteListen','siteRefresh']){
    $(id).addEventListener('pointerdown',pin);
    $(id).addEventListener('click',pin);
  }
  picker.addEventListener('keydown',pin);
  $('siteNote').addEventListener('input',pin);
  picker.onchange=()=>change(options().find(item=>item.key===picker.value)||room);
  $('siteNext').onclick=next;
  $('siteSwitch').onclick=()=>{if($('siteNote').value.trim())return report(t('Save the note first.','पहले नोट सेव करें।'));review=!review;render();};
  $('siteStart').onclick=()=>open('first');
  $('siteOpen').onclick=()=>open(ctx.selectedObject()?'object':'first');
  $('objectPhoto').onclick=()=>open('object');
  $('siteVideo').onclick=()=>open('room');
  $('siteRefresh').onclick=()=>{report('');sync();refresh();};
  $('siteListen').onclick=()=>{
    const hi=document.documentElement.lang==='hi',name=selected.label.replace(/^Beam /,hi?'बीम ':'Beam ');
    const text=selected===room?$('siteAsk').textContent:t('Take a photo of '+name+', marked orange. If the position is different, record a voice note.',
      'नारंगी रंग से दिखाए गए '+name+' की फोटो लें। जगह अलग है तो बोलकर बताएँ।');
    speechSynthesis.cancel();
    const voice=new SpeechSynthesisUtterance(text);
    voice.lang=hi?'hi-IN':'en-IN';
    voice.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))report(t('Speech unavailable on this device.','इस डिवाइस पर आवाज़ उपलब्ध नहीं है।'));};
    speechSynthesis.speak(voice);
  };
  dialog.oncancel=e=>{if(busy||($('siteNote').value.trim()&&!confirm(t('Discard unsaved note?','नोट हटाएँ?'))))e.preventDefault();};
  $('siteEditPoint').onclick=()=>{
    const point=selected.point;
    if(!point||busy||!canCapture())return;
    $('siteClose').click();
    if(!dialog.open)ctx.editPoint(point);
  };
  $('siteClose').onclick=()=>{if(!busy&&(!$('siteNote').value.trim()||confirm(t('Discard unsaved note?','नोट हटाएँ?'))))dialog.close();};
  $('sitePreviewSurvey').onclick=ctx.preview;
  $('sitePreview').onclick=()=>{
    // Respect the normal recording and unsaved-note guards before leaving.
    $('siteClose').click();
    if(!dialog.open)ctx.preview();
  };
  dialog.onclose=()=>{
    token++;window.speechSynthesis?.cancel();release();$('siteFiles').replaceChildren();rows=[];
    if($('handoffSheet').open)summary();
  };
  async function save(files,note=''){
    if(busy||!dialog.open||!canCapture()||!files.length)return;
    pin();
    const interrupted=loading;
    busy=true;token++;controls();report('');
    const errors=[],original=selected;
    for(const file of files){
      try{
        const {kind,mime,blob}=file?await prepareFile(file):{kind:'note',mime:'',blob:null};
        if(!canCapture())throw Error(t('Check your account and retry.','अपना अकाउंट जाँचें और फिर कोशिश करें।'));
        const item=kind==='video'?room:original;
        ctx.prepare(data.id,item.f||item.point);
        const record={id:crypto.randomUUID(),room_id:data.id,owner,target:item.key,label:item.label,
          position:item.position,fingerprint:kind==='video'?videoProof:item.fingerprint,captured_at:new Date().toISOString(),
          kind,note,mime,blob,bytes:blob?.size||0};
        await saveLocal(record);
        rows=mergeMedia(rows,[record]);
        remote()?.countFiles();
        if(note)resetNote();
        if(kind==='video'&&!$('siteNote').value.trim())selected=room;
      }catch(error){
        errors.push((file?.name?file.name+' · ':'')+(error.name==='QuotaExceededError'?t('Storage full. Keep the original.','जगह खाली करें। मूल फ़ाइल रखें।'):error.message));
      }
    }
    busy=false;loading=false;render();sync();
    if(interrupted)void refresh();
    if(errors.length){
      report(t('Not saved · ','सेव नहीं हुआ · ')+errors.join(' / '));
      $('siteError').scrollIntoView({block:'nearest'});
    }
    navigator.storage?.persist?.().catch(()=>{});
  }
  $('siteWrite').onclick=()=>{$('siteNoteBox').hidden=false;$('siteNote').focus();};
  $('siteSaveNote').onclick=()=>{
    const text=$('siteNote').value.trim();
    if(text)save([null],text);else $('siteNote').focus();
  };
  for(const [button,input] of [['siteCamera','siteLens'],['siteRecordVideo','siteFilm'],['sitePick','siteGallery']]){
    const field=$(input);
    let target;
    $(button).onclick=()=>{
      target={data,selected};
      field.click();
    };
    field.oncancel=()=>{target=null;};
    field.onchange=()=>{
      const files=Array.from(field.files),snapshot=target;
      field.value='';target=null;
      if(snapshot&&(data!==snapshot.data||selected!==snapshot.selected)){
        if(dialog.open)report(t('Selection changed. Choose the file again.','चयन बदल गया है। फ़ाइल फिर से चुनें।'));
        return;
      }
      if(files.length)save(files);
    };
  }
  function stop(){
    if(recorder?.state==='recording')recorder.stop();
    clearTimeout(stopTimer);
  }
  $('siteVoice').onclick=async()=>{
    if(recorder)return stop();
    if(micRequest){micRequest=null;busy=false;render();if(loading)void refresh();return;}
    if(!canCapture()||busy)return;
    let stream;
    const request=micRequest={};
    $('siteVoice').textContent=t('Cancel mic','रद्द करें');
    busy=true;token++;report('');controls();window.speechSynthesis?.cancel();
    try{
      if(!window.MediaRecorder)throw Error();
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(request!==micRequest){stream.getTracks().forEach(track=>track.stop());return;}
      micRequest=null;
      recorder=new MediaRecorder(stream);
      const chunks=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onstop=()=>{
        clearTimeout(stopTimer);
        const blob=new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type});
        stream.getTracks().forEach(track=>track.stop());
        recorder=null;busy=false;render();save([blob]);
      };
      recorder.start();
      stopTimer=setTimeout(stop,120000);
      $('siteVoice').textContent=t('Stop & save','रोकें और सेव करें');
      controls();
    }catch{
      stream?.getTracks().forEach(track=>track.stop());
      if(!stream&&request!==micRequest)return;
      micRequest=null;busy=false;recorder=null;render();
      if(loading)void refresh();
      report(t('Allow microphone access, choose an audio file or write a note.','माइक की अनुमति दें, ऑडियो चुनें या नोट लिखें।'));
    }
  };
  return {summary,sync,online,point:p=>open('point',p),review:()=>open('review')};
}
