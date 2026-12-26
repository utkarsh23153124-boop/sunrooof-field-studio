// Independent 90 degree views. Never send room records or user photos to
// the client viewer. The atlas can be displayed without a WebGL context.
export const faces=[
  [[0,0,-1],[0,1,0],''],[[1,0,0],[0,1,0],'rotateY(-90deg)'],
  [[0,0,1],[0,1,0],'rotateY(180deg)'],[[-1,0,0],[0,1,0],'rotateY(90deg)'],
  [[0,1,0],[0,0,1],'rotateX(-90deg)'],[[0,-1,0],[0,0,-1],'rotateX(90deg)']
];

export function startVideo(canvas){
  const mime=['video/mp4','video/webm;codecs=vp8','video/webm'].find(s=>window.MediaRecorder?.isTypeSupported(s));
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
      a.href=url;a.download='SUNROOOF-tour.'+(mime.includes('mp4')?'mp4':'webm');a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    rec.start();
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
