import {hours} from './daylight.js';
// Independent 90 degree views. Never send room records or user photos to
// the client viewer. The atlas can be displayed without a WebGL context.
export const faces=[
  [[0,0,-1],[0,1,0],''],[[1,0,0],[0,1,0],'rotateY(-90deg)'],
  [[0,0,1],[0,1,0],'rotateY(180deg)'],[[-1,0,0],[0,1,0],'rotateY(90deg)'],
  [[0,1,0],[0,0,1],'rotateX(-90deg)'],[[0,-1,0],[0,0,-1],'rotateX(90deg)']
];

export function startVideo(canvas,name='tour'){
  const formats=['video/mp4','video/webm;codecs=vp8','video/webm'];
  // Prefer H.264 for clips sent to phones. Some browsers default to VP9 in MP4.
  if(name==='daylight')formats.unshift('video/mp4;codecs=avc1.42E01F','video/mp4;codecs=avc1');
  const mime=formats.find(s=>window.MediaRecorder?.isTypeSupported(s));
  if(!mime||!canvas.captureStream)throw Error('Video unavailable');
  const stream=canvas.captureStream(24),chunks=[];
  const release=()=>stream.getTracks().forEach(t=>t.stop());
  let save=false,rec;
  try{
    rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    rec.onstop=()=>{
      release();
      if(!save||!chunks.length)return;
      const a=document.createElement('a');
      const url=URL.createObjectURL(new Blob(chunks,{type:mime}));
      a.href=url;a.download='SUNROOOF-'+name+'.'+(mime.includes('mp4')?'mp4':'webm');a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    if(name==='daylight')rec.start(1000);
    else rec.start();
  }catch(e){release();throw e;}
  return keep=>{save=keep;if(rec.state!=='inactive')rec.stop();else release();};
}

// Interactive six-face CSS cube. Face order and up vectors match the export.
export function openPanorama(src,title){
  const root=document.createElement('dialog');
  root.className='quote-tour';
  const node=(tag,text,parent=root)=>{
    const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
  };
  const row=node('div','');node('strong',title,row);node('button','Close',row).onclick=()=>root.close();
  const stage=node('div',''),cube=node('div','',stage);stage.tabIndex=0;
  stage.className='tour-stage';cube.className='tour-cube';
  faces.forEach(([, ,rotation],i)=>{
    const face=node('div','',cube);
    face.style.transform=rotation+' translateZ(-499.7px)';
    face.style.backgroundImage='url("'+src+'")';
    face.style.backgroundPosition=(i%3)*50+'% '+Math.floor(i/3)*100+'%';
  });
  const tools=node('div','');
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  let yaw=0,pitch=55,zoom=1,start;
  function paint(){
    const focal=Math.max(60,Math.min(stage.clientWidth,stage.clientHeight)*.52*zoom);
    stage.style.perspective=focal+'px';
    // Put the eye at the centre of all six faces, also when zooming.
    cube.style.transform='translateZ('+focal+'px) rotateX('+pitch+'deg) rotateY('+yaw+'deg)';
  }
  node('button','−',tools).onclick=()=>{zoom=Math.max(.44,zoom/1.25);paint();};
  node('button','Look up',tools).onclick=()=>{pitch=90;yaw=0;paint();};
  node('button','Room',tools).onclick=()=>{pitch=0;yaw=0;zoom=1;paint();};
  node('button','+',tools).onclick=()=>{zoom=Math.min(3,zoom*1.25);paint();};
  node('small','Drag to look around · Illustrative view');
  stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);start=e;};
  stage.onpointermove=e=>{
    if(start?.pointerId!==e.pointerId||!stage.hasPointerCapture(e.pointerId))return;
    yaw-=(e.clientX-start.clientX)*.24/zoom;pitch=clamp(pitch+(e.clientY-start.clientY)*.24/zoom,-90,90);start=e;paint();
  };
  stage.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();yaw+=e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0;
    pitch=clamp(pitch+(e.key==='ArrowUp'?10:e.key==='ArrowDown'?-10:0),-90,90);paint();
  };
  const observer=new ResizeObserver(paint);
  root.onclose=()=>{observer.disconnect();root.remove();};
  document.body.append(root);root.showModal();observer.observe(stage);stage.focus();paint();
}

// Render the expensive WebGL views once, then animate only the wipe and captions.
// Avoid re-painting the same export frame on high refresh rate screens.
// A stalled compositor must not consume an entire time-of-day transition.
export function daylightClock(){
  let previous,elapsed=0;
  return now=>{
    if(previous!==undefined){
      const step=now-previous;
      if(step<1000/24)return null;
      elapsed+=Math.min(100,step);
    }
    previous=now;
    return elapsed;
  };
}
export async function recordDaylight(frames,wait,tr){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const w=canvas.width=frames[0].width&~1,h=canvas.height=frames[0].height&~1;
  wait.querySelector('strong').textContent=tr('Recording video…');
  wait.querySelector('button').before(canvas);
  const caption=(label,x,y,size,align)=>{
    ctx.font='600 '+size+'px system-ui';ctx.textAlign=align;
    ctx.shadowColor='#082318';ctx.shadowBlur=6;ctx.fillStyle='white';
    ctx.fillText(label,x,y);ctx.shadowBlur=0;
  };
  function paint(t){
    const i=Math.min(hours.length-1,Math.floor(t/4000)),time=t-4000*i;
    const p=Math.min(1,Math.max(0,(time-680)/1650)),left=w*(1-p*p*(3-2*p));
    ctx.drawImage(frames[i*2+1],0,0,w,h);
    if(left>0){
      ctx.save();ctx.beginPath();ctx.rect(0,0,left,h);ctx.clip();
      ctx.drawImage(frames[i*2],0,0,w,h);ctx.restore();
      if(left<w){ctx.fillStyle='white';ctx.fillRect(left-1,0,2,h);}
    }
    const size=Math.min(w*.047,h*.063),gap=size*.85;
    const shade=ctx.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#0a2622aa');shade.addColorStop(.22,'#0a262200');
    shade.addColorStop(.78,'#0a262200');shade.addColorStop(1,'#0a2622bb');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    caption('SUNROOOF',gap,gap+size*.8,size*.8,'left');
    caption(hours[i][1],w-gap,gap+size*.8,size,'right');
    if(left>w*.28)caption(tr('Before'),gap,h-gap,size*.79,'left');
    if(left<w*.72)caption(tr('After'),w-gap,h-gap,size*.79,'right');
    caption('Illustrative lighting',w/2,h-gap,size*.49,'center');
  }
  paint(0);
  const finish=startVideo(canvas,'daylight');
  let keep=false;
  try{
    const tick=daylightClock(),duration=hours.length*4000;
    while(wait.open&&!document.hidden){
      const now=await new Promise(resolve=>requestAnimationFrame(resolve));
      if(!wait.open||document.hidden)break;
      const time=tick(now);
      if(time===null)continue;
      paint(time);
      if(time>=duration){keep=true;break;}
    }
  }finally{finish(keep);}
}
