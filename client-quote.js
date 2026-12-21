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
  await Promise.all([...document.images].map(i=>i.decode()));
  button.onclick=()=>window.print();button.hidden=false;
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
show().catch(()=>{status.textContent='Could not load the quotation. Check your connection and reload.';document.body.append(status);});
