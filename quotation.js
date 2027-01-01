import {planTitle} from './quote-rooms.js';
import {revision} from './quotation/revision.js';
import {configure,quotationMaster,quotationCountries,countryDefaults} from './quotation/country-pricing.js';
import {commercialMoney,commercialQuote,roomLine} from './quotation/commercial.js';
import {quotationDocument} from './quotation/quotation-document.js';
import {withSymbols} from './openings.js';
import {drawingOrder} from './model.js';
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
  const shapes=drawingOrder(withSymbols(scene).paths);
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
    const fill={SunkenSlab:'#ede5fc',Column:'#262929',Beam:'#cdebd4',FirePipe:'#f9c9c5',Duct:'#dcebed'}[s.layer];
    el.setAttribute('fill',s.closed?fill||'#eff3f3':'none');
    el.setAttribute('stroke',s.layer==='SunkenSlab'?'#7953a2':s.layer==='FirePipe'?'#bf3030':s.layer==='Wall'?'#203836':'#65837c');
    el.setAttribute('stroke-width',s.layer==='Wall'?pad*.09:pad*.036);
    if(s.bulge&&s.layer==='Door'&&!s.feature.swing)el.setAttribute('stroke-dasharray',pad*.12);
    svg.append(el);
  }
  svg.append(product.cloneNode(true));
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
// Only standard wording for new offers. Keep the approved price book,
// beneficiary name, customer details and already issued terms intact.
export function proposalTerm(term){
  return term.replace(/For Sunro+f ceilings,/gi,'For panel ceilings,')
    .replace(/around the sunro+f structure area/gi,'around the panel structure area')
    .replace(/The Sunro+f doesn't come/gi,"The ceiling system doesn't come")
    .replace(/Installation of Sunro+f at the site/gi,'Installation of the ceiling system at the site')
    .replace(/Sunro+f will not arrange these items on their own/gi,'We will not arrange these items ourselves')
    .replace(/wherein Sunro+f is not responsible/gi,'wherein we are not responsible');
}
export function calculateOffer(book,client,rooms,catalog,remotes){
  const config=countryDefaults(client.country);
  if(client.country!=='IN'&&client.tax==='included')Object.assign(config,{taxMode:'calculated',taxLabel:'VAT'});
  const master=quotationMaster(book.master,config);
  const lines=rooms.flatMap(r=>quoteLines(r.groups,catalog,r.name,r.floor));
  for(const [product,quantity] of remotes){
    if(!product.includes('Remote')||!Object.hasOwn(master.rates,product)||!Number.isSafeInteger(quantity)||quantity<1||quantity>10000)
      throw Error('Check the remote quantity.');
    lines.push({product,kind:'remote',quantity,area:'',floor:''});
  }
  const q=commercialQuote(lines,master.rates,{mode:client.mode,value:client.discount||0},
    {...config,gst:client.tax==='included',freight:client.freight?{mode:'manual',amount:client.freight}:undefined});
  return {q,master:{steps:master.steps,terms:master.terms.map(proposalTerm),scope:master.scope}};
}
// Compose one bounded image per room for both print and the existing link
// format. Preserve the entire measured plan alongside the selected illustration.
export async function illustratedPlan(src,rendered){
  if(!rendered)return src;
  const [plan,view]=await Promise.all([src,rendered].map(async url=>{
    const img=new Image();img.src=url;await img.decode();return img;
  }));
  const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=960;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1400,960);
  const fit=(img,x,y,w,h)=>{
    const scale=Math.min(w/img.width,h/img.height);
    const a=img.width*scale,b=img.height*scale;
    ctx.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);
  };
  if(view.width>view.height*1.3){
    fit(plan,0,0,1400,500);fit(view,0,510,1400,450);
  }else{
    fit(plan,0,0,770,960);fit(view,780,0,620,960);
  }
  return canvas.toDataURL('image/jpeg',.92);
}
async function jpeg(src){
  if(src.startsWith('data:image/jpeg;base64,'))return src;
  const image=new Image();image.src=src;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=960;
  const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1400,960);ctx.drawImage(image,0,0);
  return canvas.toDataURL('image/jpeg',.91);
}
export function openQuotation({groups,catalog,room,site,siteClient,siteFloor,scene,product,rendered,scenePath,validate,exportVersion,signIn,loadRates,
  extras=[],readExtra,currentSync,links,linkStore,verifyRooms}){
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
      <details class="other-rooms"><summary>Add rooms</summary><small>Choose rooms for this client. Missing a room? Open it in Cloud rooms first.</small>
        <div class="room-list"></div><button type="button" class="clear-rooms">Remove extra rooms</button></details>
      <details><summary>Contact &amp; site</summary>
        <label>Mobile<input name="mobile" type="tel" autocomplete="tel" maxlength="28"></label>
        <label>Email<input name="email" autocomplete="email" type="email" maxlength="100"></label>
        <label>Site address<input name="address" maxlength="180"></label>
        <div class="quote-pair"><label>City<input name="city" maxlength="60"></label><label>Zone<input name="zone" maxlength="60"></label></div>
        <label>Quotation reference<input name="number" maxlength="50"></label>
      </details>
      <details><summary>Pricing &amp; remotes</summary>
        <label>Country<select name="country"></select></label>
        <div class="quote-pair"><label>Discount<select name="mode"><option value="percent">Percent</option><option value="amount">Amount</option><option value="final">Final price</option></select></label>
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
  <div class="sharing" hidden>
    <small>Anyone with the link can see these plans, prices and client details.</small>
    <div class="quote-pair"><button type="button" class="publish">Create link</button><button type="button" class="update" hidden>Update same link</button></div>
    <div class="existing" hidden><select aria-label="Saved links"></select><div class="chosen-link" hidden><strong></strong><input aria-label="Client link" readonly>
    <div class="quote-pair"><button type="button" class="copy">Copy link</button><button type="button" class="disable">Disable link</button></div></div></div>
    <details class="recover-link"><summary>Use a link from another device</summary>
      <input aria-label="Existing quotation link" type="url" placeholder="Paste quotation link">
      <button type="button">Check link</button></details>
    <small role="status"></small></div>
  <p role="alert"></p><iframe title="Client quotation preview"></iframe></section>`;
  const $=s=>dialog.querySelector(s);
  const form=$('form'),get=name=>form.elements.namedItem(name),error=$('form [role=alert]'),preview=$('section'),frame=$('iframe');
  const submit=$('[type=submit]'),print=$('section .primary');
  get('room').value=room;get('address').value=site||'';
  if(siteClient&&siteClient.length<=get('name').maxLength)get('name').value=siteClient;
  if(siteFloor&&siteFloor.length<=get('floor').maxLength)get('floor').value=siteFloor;
  $('form button').onclick=()=>dialog.close();
  $('section button').onclick=()=>{preview.hidden=true;form.hidden=false;frame.onload=null;frame.removeAttribute('srcdoc');};
  dialog.onclose=()=>{if(loadRates)prices=null;dialog.remove()};
  document.body.append(dialog);dialog.showModal();
  const remoteLines=[];
  const selected=new Map();
  const extraBox=$('.other-rooms');
  extraBox.hidden=!extras.length;
  function countRooms(){
    extraBox.querySelector('summary').textContent=selected.size?'Rooms in quote · '+(1+selected.size):'Add rooms ('+extras.length+' available)';
    $('.clear-rooms').hidden=!selected.size;
  }
  for(const r of extras){
    const line=document.createElement('div'),label=document.createElement('label'),tick=document.createElement('input');
    const floor=document.createElement('input'),note=document.createElement('small');
    tick.type='checkbox';floor.placeholder='Floor';floor.maxLength=32;floor.hidden=true;
    floor.setAttribute('aria-label','Floor for '+r.name);
    label.append(tick,r.name);line.append(label,floor,note);$('.room-list').append(line);
    if(r.reason){tick.disabled=true;note.textContent=r.reason;}
    tick.oninput=()=>{
      note.textContent='';selected.delete(r.key);floor.hidden=true;
      if(tick.checked)try{
        const data=readExtra(r);
        selected.set(r.key,{...data,name:r.name,floor});floor.hidden=false;
        if(data.site&&data.site!==site)note.textContent='Check site · '+data.site;
      }catch(err){tick.checked=false;note.textContent=r.name+' · '+err.message;}
      countRooms();
    };
  }
  countRooms();
  $('.clear-rooms').onclick=()=>{
    for(const tick of extraBox.querySelectorAll(':checked')){tick.checked=false;tick.oninput();}
    render();
  };
  function checkAll(){
    validate();
    return [...selected.values()].map(r=>r.validate());
  }
  function calculate(){
    checkAll();
    const client=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
    const rooms=[{name:client.room,floor:client.floor,groups,plan:()=>({scene,product,rendered})},
      ...[...selected.values()].map(r=>({...r,floor:r.floor.value.trim()}))];
    if(rooms.length>30)throw Error('Select up to 30 rooms for one quotation.');
    const remotes=remoteLines.filter(([,input])=>input.valueAsNumber>0).map(([p,i])=>[p,i.valueAsNumber]);
    return {client,rooms,remotes,...calculateOffer(prices,client,rooms,catalog,remotes)};
  }
  function render(){
    const box=$('.quote-totals');box.replaceChildren();submit.disabled=true;error.textContent='';
    try{
      const {q}=calculate();
      const row=(name,value)=>{
        const div=document.createElement('div'),b=document.createElement('b');div.append(name);b.textContent=typeof value==='string'?value:commercialMoney(value,q.currency);div.append(b);box.append(div);
      };
      for(const item of q.items)row(item.product+' × '+item.quantity+(item.area&&(groups.length>1||selected.size)?' · '+item.area:''),item.amount);
      if(q.courtesy.amount)row('Discount',-q.courtesy.amount);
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
  const share=$('.sharing'),notice=$('.sharing [role=status]'),picker=$('.existing select'),url=$('.existing input');
  let active=null,storeKey;
  function savedLinks(){
    try{
      const records=JSON.parse(linkStore.getItem(storeKey)||'[]');
      return records.filter(r=>/^[a-f0-9-]{36}$/.test(r?.id)&&Number.isSafeInteger(r.version)&&r.version>0);
    }catch{return [];}
  }
  function remember(id,record){
    const list=savedLinks().filter(r=>r.id!==id);
    if(record)list.unshift({id,date:record.date,version:record.version});
    linkStore.setItem(storeKey,JSON.stringify(list));
  }
  function showLinks(info=null){
    active=info;
    share.hidden=false;notice.textContent='';
    storeKey='proposal-links:'+currentSync().id;
    const history=savedLinks();
    picker.replaceChildren(new Option('Choose an existing link…',''),
      ...history.map((r,i)=>new Option('Link '+(history.length-i)+' · '+r.date+' · v'+r.version,r.id)));
    picker.value=active?.id||'';
    $('.existing').hidden=!history.length&&!active;
    $('.chosen-link').hidden=$('.update').hidden=!active;
    $('.publish').textContent=active?'Create new link':'Create link';
    $('.chosen-link strong').textContent=active?active.name+' · '+active.date+' · v'+active.version:'';
    url.value=active?location.origin+'/quotation/'+active.id:'';
  }
  function linkError(e,id){
    if(id&&(e.status===404||e.status===410)){
      try{remember(id,null);}catch{}
    }
    if(id)showLinks();
    notice.textContent=e.message;
  }
  async function chooseLink(id){
    showLinks();
    if(!id)return;
    preview.inert=true;
    try{
      const info=await links({action:'info',id});
      if(info.name!==offer.client.name)throw Error('This link is for '+info.name+'. Check the client name or create a new link.');
      remember(id,info);showLinks(info);
      $('.recover-link input').value='';$('.recover-link').open=false;
      notice.textContent='Selected link for '+info.name+'. Check the preview before updating.';
    }catch(e){linkError(e,id);}
    finally{preview.inert=false;}
  }
  $('.recover-link button').onclick=()=>{
    let u;
    try{u=new URL($('.recover-link input').value);}catch{}
    if(u?.origin!==location.origin||!/^\/quotation\/[a-f0-9-]{36}$/.test(u.pathname)){
      notice.textContent='Paste a quotation link.';return;
    }
    return chooseLink(u.pathname.split('/').pop());
  };
  picker.onchange=()=>chooseLink(picker.value);
  url.onclick=()=>url.select();
  async function verifyLink(){
    const info=await links({action:'info',id:active.id});
    if(info.version!==active.version||info.name!==offer.client.name)
      throw Error('This link changed. Select it again to check the latest version.');
    return info;
  }
  $('.copy').onclick=async()=>{
    preview.inert=true;
    try{
      await verifyLink();
      try{await navigator.clipboard.writeText(url.value);notice.textContent='Link copied.';}
      catch{preview.inert=false;url.focus();url.select();notice.textContent='Select Copy to share this link.';}
    }catch(e){linkError(e,active?.id);}
    finally{preview.inert=false;}
  };
  async function publish(action){
    if(action==='create'&&active&&!confirm('Create another link? The current link will stay active.'))return;
    preview.inert=true;dialog.oncancel=e=>e.preventDefault();notice.textContent='Checking…';
    try{
      const data={action};
      if(action!=='create'){
        const info=await verifyLink();
        notice.textContent='';
        const message=action==='disable'?'Disable the link for '+info.name+'?':
          'Replace the quotation for '+info.name+' with the preview for '+offer.client.name+'? Everyone with this link will see the change.';
        if(!confirm(message))return;
        Object.assign(data,{id:active.id,version:active.version});
      }
      notice.textContent='Saving…';
      if(action!=='disable'){
        const {client,remotes,rooms,images,q}=offer;
        const plans=[];
        for(const image of images)plans.push(await jpeg(image.after));
        const refs=[currentSync(),...checkAll()];version?.validate();
        if(refs.some(r=>!r?.id||r.pending))throw Error('Sync the selected rooms first.');
        Object.assign(data,{client,remotes,expected:q,rooms:rooms.map(({name,floor},i)=>({name,floor,sync:refs[i],image:plans[i],panorama:images[i].panorama,daylight:images[i].daylight}))});
        if(new Blob([JSON.stringify(data)]).size>4000000)throw Error('Link too large. Remove a 3D preview or select fewer rooms.');
      }
      const result=await links(data);
      const next=action==='disable'?null:{...result,date:offer.client.date,name:offer.client.name};
      try{remember(result.id,next);}
      catch{
        showLinks(next);
        notice.textContent=next?'Save this link now. Device storage is full.':'Link disabled.';return;
      }
      showLinks(next);
      notice.textContent=action==='disable'?'Link disabled.':action==='update'?'Link updated.':'Link ready. Copy it to share.';
    }catch(e){linkError(e,action==='create'?null:active?.id);}
    finally{preview.inert=false;dialog.oncancel=null;}
  }
  for(const [selector,action] of [['.publish','create'],['.update','update'],['.disable','disable']])
    $(selector).onclick=()=>publish(action);
  let version,offer;
  form.onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;error.textContent='';
    try{
      const {client,q,master,rooms,remotes}=calculate();
      if(!client.name||!client.room)throw Error('Enter a client and room name.');
      form.inert=true;
      version=await exportVersion();
      validate();version?.validate();
      if(version?.label.startsWith('DRAFT'))throw Error('Reconnect and verify the cloud drawing before quoting.');
      if(!dialog.open)return;
      if(verifyRooms)await verifyRooms(checkAll());
      checkAll();version?.validate();
      if(!dialog.open)return;
      const images=[];
      for(const r of rooms){
        const {scene,product,rendered}=r.plan();
        const after=await illustratedPlan(proposalPlan(scene,product,scenePath),rendered?.url??rendered);
        if(!dialog.open)return;
        images.push({name:planTitle([r.floor,r.name].filter(Boolean).join(' · '),r.groups),after,panorama:rendered?.panorama,daylight:rendered?.daylight});
      }
      checkAll();version?.validate();
      client.date=new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
      const html=quotationDocument(client,q,master,images);
      offer={client,remotes,rooms,images,q};
      $('section p').textContent='';
      if(links)showLinks();
      else $('section p').textContent='For a client link, sign in as admin and open a cloud room.';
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
  print.onclick=async()=>{
    print.disabled=true;
    const doc=frame.contentDocument;
    try{
      checkAll();version?.validate();
      if(version){
        preview.inert=true;
        const latest=await exportVersion();
        if(!latest||latest.label.startsWith('DRAFT'))throw Error('Reconnect to check the rooms before printing.');
        await verifyRooms(checkAll());
        checkAll();version.validate();latest.validate();
      }
      if(!dialog.open||preview.hidden||doc!==frame.contentDocument)return;
      $('section p').textContent='';
      frame.contentWindow.print();
    }catch(err){$('section p').textContent=err.message;dialog.scrollTop=0;}
    finally{preview.inert=false;print.disabled=false;}
  };
}
