import {timeStrip} from './daylight.js';
import {quotationDocument,prepareQuotationLogo} from './quotation/quotation-document.js';
const status=document.querySelector('#status'),button=document.querySelector('button');
async function show(){
  const id=location.pathname.split('/').filter(Boolean).at(-1);
  const result=await fetch('/api/proposals?id='+encodeURIComponent(id),{cache:'no-store'});
  if([400,404,410].includes(result.status)){
    status.textContent='This link is no longer available. Please ask SUNROOOF for a new link.';return;
  }
  if(!result.ok)throw Error();
  const {client,q,master,images}=await result.json();
  await prepareQuotationLogo();
  const doc=new DOMParser().parseFromString(quotationDocument(client,q,master,images),'text/html');
  document.head.append(doc.querySelector('style'));
  status.replaceWith(doc.querySelector('main'));
  document.querySelectorAll('main section.room').forEach((section,i)=>{
    const image=images[i];
    if(image?.daylight){
      const view=document.createElement('button');
      view.className='open-day';
      view.textContent='Before / After · See different times';
      view.onclick=()=>openDaylight(image.daylight,image.name);
      section.querySelector('h2').after(view);
    }
    if(!image?.panorama)return;
    const view=document.createElement('button');view.className='open-tour';view.textContent='Explore room in 360°';
    view.onclick=async()=>{
      try{const {openPanorama}=await import('./room-tour.js');openPanorama(image.panorama,image.name);}
      catch{view.textContent='Could not open 360°. Tap to retry.';}
    };
    section.querySelector('h2').after(view);
  });
  await Promise.all([...document.images].map(i=>i.decode()));
  button.onclick=()=>window.print();button.hidden=false;
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
show().catch(()=>{status.textContent='Could not load the quotation. Check your connection and reload.';document.body.append(status);});

// A matched pair per hour lets clients compare without loading WebGL or survey data.
function openDaylight({frames,index,open},name){
  const dialog=document.createElement('dialog');
  dialog.className='day-dialog';
  dialog.setAttribute('aria-label','Daylight preview');
  dialog.innerHTML=`<header><strong></strong><button type="button" aria-label="Close">✕</button></header>
    <div class="day-scene">
      <div class="day-pair"><img alt="After"><img alt="Before"></div>
      <b>Before</b><b>After</b><i aria-hidden="true">↔</i>
      <input type="range" aria-label="Before / After" min="0" max="100" value="42">
    </div>
    <footer><span>Drag to compare · Illustrative lighting</span><button type="button"></button></footer>`;
  const get=s=>dialog.querySelector(s);
  get('strong').textContent=name;
  get('header button').onclick=()=>dialog.close();
  const scene=get('.day-scene'),slider=get('input'),doors=get('footer button');
  const [before,after]=scene.querySelectorAll('b');
  function slide(){
    const pct=+slider.value;
    scene.style.setProperty('--split',pct+'%');
    before.hidden=pct<25;after.hidden=pct>75;
    slider.setAttribute('aria-valuetext','Before '+pct+'%, After '+(100-pct)+'%');
  }
  slider.oninput=slide;
  slide();
  const template=get('.day-pair');
  let pair=template,revision=0;
  function render(){
    const start=(index+(open?4:0))*2;
    const ticket=++revision,next=template.cloneNode(true);
    next.children[0].src=frames[start+1];next.children[1].src=frames[start];
    // Decode both sides before the transition to avoid flashes on phones.
    const previous=pair;
    if(previous===template){
      previous.replaceWith(next);pair=next;
    }else{
      Promise.all([...next.children].map(img=>img.decode())).then(()=>{
        if(ticket!==revision||!dialog.open)return;
        pair=next;
        if(matchMedia('(prefers-reduced-motion: reduce)').matches){
          previous.replaceWith(next);return;
        }
        previous.after(next);
        next.classList.add('day-overlay');
        const fade=next.animate([{opacity:0},{opacity:1}],{duration:520,easing:'ease-in-out'});
        fade.onfinish=()=>{
          previous.remove();
          next.classList.remove('day-overlay');
        };
      }).catch(()=>{if(ticket===revision)get('footer span').textContent='Could not load this view.';});
    }
    doors.textContent=open?'Close doors':'Open doors';
  }
  doors.hidden=frames.length!==16;
  doors.onclick=()=>{open=!open;render();};
  const strip=timeStrip(i=>{
    index=i;
    if(+slider.value>60){slider.value=42;slide();}
    render();
  },index);
  scene.after(strip.row);
  dialog.onclose=()=>{strip.dispose();dialog.remove();};
  document.body.append(dialog);
  render();dialog.showModal();
}
