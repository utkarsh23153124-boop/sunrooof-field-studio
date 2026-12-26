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
