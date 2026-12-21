import {revision} from './quotation/revision.js';
import {configure,quotationMaster,quotationCountries,countryDefaults} from './quotation/country-pricing.js';
import {commercialMoney,commercialQuote,roomLine} from './quotation/commercial.js';
import {quotationDocument,prepareQuotationLogo} from './quotation/quotation-document.js';
import {withSymbols} from './openings.js';
import {arcExtrema} from './curves.js';

let prices;
export async function verifyBook(text){
  if(!globalThis.crypto?.subtle)throw Error('Use HTTPS or localhost to verify the quotation file.');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==revision)
    throw Error('This price file does not match the approved PRE revision.');
  return JSON.parse(text);
}
export function quoteLines(groups,catalog,room,floor){
  return groups.map(group=>{
    const u=group[0],design=catalog.designs.find(d=>d.code===u.family);
    if(!design?.colours.some(c=>c.code===u.finish)||group.some(p=>p.family!==u.family||p.finish!==u.finish))throw Error('Review the product finish.');
    return roomLine({design,colour:{code:u.finish},lay:{units:group},name:u.area?room+' / '+u.area:room,floor});
  });
}
// Build a clean plan from world coordinates, independent of pan, zoom and selection overlays.
function proposalPlan(scene,product,scenePath){
  const shapes=withSymbols(scene).paths;
  const pts=scene.walls.flatMap(w=>[w.start,w.end,...arcExtrema(w)]).concat(shapes.flatMap(s=>s.points));
  const edges=k=>{const v=pts.map(p=>p[k]);return [Math.min(...v),Math.max(...v)]};
  const [l,r]=edges('x'),[t,b]=edges('y'),pad=Math.max(r-l,b-t)*.045;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox',[l-pad,t-pad,r-l+2*pad,b-t+2*pad].join(' '));
  svg.setAttribute('width',1400);svg.setAttribute('height',960);
  for(const s of shapes){
    const el=document.createElementNS(ns,s.center?'circle':'path');
    if(s.center){
      el.setAttribute('cx',s.center.x);el.setAttribute('cy',s.center.y);el.setAttribute('r',s.radius||pad*.05);
    }else el.setAttribute('d',scenePath(s));
    const fill={Column:'#262929',Beam:'#cdebd4',FirePipe:'#f9c9c5',Duct:'#dcebed'}[s.layer];
    el.setAttribute('fill',s.closed?fill||'#eff3f3':'none');
    el.setAttribute('stroke',s.layer==='FirePipe'?'#bf3030':s.layer==='Wall'?'#203836':'#65837c');
    el.setAttribute('stroke-width',s.layer==='Wall'?pad*.09:pad*.036);
    if(s.bulge&&s.layer==='Door'&&!s.feature.swing)el.setAttribute('stroke-dasharray',pad*.12);
    svg.append(el);
  }
  svg.append(product.cloneNode(true));
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
export function openQuotation({groups,catalog,room,site,scene,product,scenePath,validate,exportVersion,signIn,loadRates}){
  const dialog=document.createElement('dialog');
  dialog.id='proposal';dialog.setAttribute('aria-labelledby','quoteTitle');
  dialog.innerHTML=`<form>
    <div class="quote-heading"><h2 id="quoteTitle">Quotation</h2><button type="button" aria-label="Close quotation">✕</button></div>
    <div class="quote-import"><p class="rate-status">Loading approved rates…</p>
      <button type="button" class="sign-in" hidden>Sign in for rates</button>
      <details><summary>Use a private PRE file</summary><label>PRE price file<input type="file" accept=".json,application/json"></label>
      <small>Checked on this device. The file stays in memory until you reload.</small></details></div>
    <fieldset hidden>
      <label>Client name<input name="name" maxlength="80" autocomplete="name" required></label>
      <div class="quote-pair"><label>Room<input name="room" maxlength="80" required></label><label>Floor<input name="floor" maxlength="32"></label></div>
      <details><summary>Contact &amp; site</summary>
        <label>Mobile<input name="mobile" type="tel" autocomplete="tel" maxlength="28"></label>
        <label>Email<input name="email" autocomplete="email" type="email" maxlength="100"></label>
        <label>Site address<input name="address" maxlength="180"></label>
        <div class="quote-pair"><label>City<input name="city" maxlength="60"></label><label>Zone<input name="zone" maxlength="60"></label></div>
        <label>Quotation reference<input name="number" maxlength="50"></label>
      </details>
      <details><summary>Pricing &amp; remotes</summary>
        <label>Country<select name="country"></select></label>
        <div class="quote-pair"><label>Wellness Courtesy<select name="mode"><option value="percent">Percent</option><option value="amount">Amount</option><option value="final">Final price</option></select></label>
        <label>Value<input name="discount" type="number" min="0" step="0.01" inputmode="decimal" value="0"></label></div>
        <label>Freight / installation<input name="freight" placeholder="Automatic" inputmode="decimal"></label>
        <label>Tax<select name="tax"></select></label>
        <div class="quote-remotes"></div>
      </details>
      <div class="quote-totals" aria-live="polite"></div>
    </fieldset>
    <p role="alert"></p><button class="primary" type="submit" hidden>Preview quotation</button>
  </form>
  <section hidden><div class="quote-heading"><button type="button">Edit</button><button type="button" class="primary">Print / Save PDF</button></div>
  <iframe title="Client quotation preview"></iframe><p role="alert"></p></section>`;
  const $=s=>dialog.querySelector(s);
  const form=$('form'),get=name=>form.elements.namedItem(name),error=$('form p'),preview=$('section'),frame=$('iframe');
  const submit=$('[type=submit]'),print=$('section .primary');
  get('room').value=room;get('address').value=site||'';
  $('form button').onclick=()=>dialog.close();
  $('section button').onclick=()=>{preview.hidden=true;form.hidden=false;frame.removeAttribute('srcdoc');};
  dialog.onclose=()=>{if(loadRates)prices=null;dialog.remove()};
  document.body.append(dialog);dialog.showModal();
  const remoteLines=[];
  function calculate(){
    validate();
    const client=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
    const config=countryDefaults(client.country);
    if(client.country!=='IN'&&client.tax==='included')Object.assign(config,{taxMode:'calculated',taxLabel:'VAT'});
    const master=quotationMaster(prices.master,config);
    const lines=quoteLines(groups,catalog,client.room,client.floor);
    for(const [product,input] of remoteLines){
      if(input.valueAsNumber>0)lines.push({product,kind:'remote',quantity:input.valueAsNumber,area:'',floor:''});
    }
    const q=commercialQuote(lines,master.rates,{mode:client.mode,value:client.discount||0},
      {...config,gst:client.tax==='included',freight:client.freight?{mode:'manual',amount:client.freight}:undefined});
    return {client,master,q};
  }
  function render(){
    const box=$('.quote-totals');box.replaceChildren();submit.disabled=true;error.textContent='';
    try{
      const {q}=calculate();
      const row=(name,value)=>{
        const div=document.createElement('div'),b=document.createElement('b');div.append(name);b.textContent=typeof value==='string'?value:commercialMoney(value,q.currency);div.append(b);box.append(div);
      };
      for(const item of q.items)row(item.product+' × '+item.quantity+(item.area&&groups.length>1?' · '+item.area:''),item.amount);
      if(q.courtesy.amount)row('Wellness Courtesy',-q.courtesy.amount);
      row(q.country?'Installation & handling':'Freight & installation',q.freight);
      if(q.country)row('Freight','As per actuals');
      row(q.taxLabel||'GST',q.taxMode==='actual'?'As per actuals':q.gst?q.tax:'Off');
      row('Grand total',q.total);
      submit.disabled=false;
    }catch(e){error.textContent=e.message;}
  }
  function ready(){
    if(!dialog.open)return;
    $('.quote-import').hidden=true;$('fieldset').hidden=false;submit.hidden=false;
    for(const c of quotationCountries)get('country').add(new Option(c.name+' · '+c.currency,c.code));
    for(const product of Object.keys(prices.master.rates).filter(k=>k.includes('Remote'))){
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='number';input.min=0;input.step=1;input.inputMode='numeric';input.placeholder='0';
      label.append(product,input);$('.quote-remotes').append(label);remoteLines.push([product,input]);
    }
    function taxes(){
      const india=get('country').value==='IN';
      get('tax').replaceChildren(...(india?[['GST 18%','included'],['GST off','off']]:[['VAT & duty as per actuals','actual'],['VAT 5%','included']]).map(a=>new Option(...a)));
    }
    taxes();render();
    form.oninput=e=>{if(e.target===get('country')){taxes();get('freight').value='';get('discount').value='0';}render();};
    form.onchange=render;
    form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true;},true);
  }
  async function accept(text){
    const verified=await verifyBook(text);if(!dialog.open)return;prices=verified;configure(prices);ready();
  }
  $('[type=file]').onchange=async e=>{
    try{
      const file=e.target.files[0];if(!file)return;
      if(file.size>250000)throw Error('Choose the approved PRE price file.');
      await accept(await file.text());
    }catch(err){error.textContent=err.message;e.target.value='';}
  };
  if(loadRates||document.documentElement.hasAttribute('data-local-pricing')){
    const input=$('[type=file]');input.disabled=true;
    const source=loadRates?loadRates():fetch('/private-pricing.json',{cache:'no-store'}).then(r=>{
      if(!r.ok)throw Error('Select the private price file.');return r.text();
    });
    source.then(accept).catch(e=>{$('.rate-status').textContent=e.message;input.disabled=false;});
  }else if(prices)ready();
  else{
    $('.rate-status').textContent='Sign in as admin to load pricing. In Cloud rooms, copy this device room to continue with the same layout.';
    $('.sign-in').hidden=false;$('.sign-in').onclick=()=>{dialog.close();signIn();};
  }
  let version;
  form.onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;error.textContent='';
    try{
      const {client,q,master}=calculate();
      if(!client.name||!client.room)throw Error('Enter a client and room name.');
      form.inert=true;
      [version]=await Promise.all([exportVersion(),prepareQuotationLogo()]);
      validate();version?.validate();
      if(version?.label.startsWith('DRAFT'))throw Error('Reconnect and verify the cloud drawing before quoting.');
      if(!dialog.open)return;
      const after=proposalPlan(scene,product,scenePath);
      const portions=new Map();
      for(const u of groups.flat()){
        const key=u.code+' '+u.finish+' · '+u.w+' × '+u.h+' mm';
        portions.set(key,(portions.get(key)||0)+1);
      }
      const name=client.room+' · '+[...portions].map(([text,n])=>(n>1?n+' × ':'')+text).join(', ');
      const html=quotationDocument(client,q,master,[{name,after}]);
      print.disabled=true;preview.hidden=false;form.hidden=true;dialog.scrollTop=0;
      frame.onload=async()=>{
        const doc=frame.contentDocument;if(!doc?.querySelector('main'))return;
        try{await Promise.all([...doc.images].map(img=>img.decode()));if(doc===frame.contentDocument)print.disabled=false;}
        catch{$('section p').textContent='Layout unavailable. Reopen the quotation.';}
      };
      frame.srcdoc=html;
    }catch(err){error.textContent=err.message;}
    finally{form.inert=false;submit.disabled=false;}
  };
  print.onclick=()=>{
    try{validate();version?.validate();frame.contentWindow.print();}
    catch(err){$('section p').textContent=err.message;}
  };
}
