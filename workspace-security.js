// UI privacy controls are separate from authorization. Postgres and the
// server still authorize every privileged request, even with an offline copy.
const make=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const requireData=({data,error})=>{if(error)throw error;return data;};
export function temporaryWorkspace(){
  const prefix='field-temporary:';
  return {prefix,getItem:k=>sessionStorage.getItem(prefix+k),
    setItem:(k,v)=>sessionStorage.setItem(prefix+k,v),removeItem:k=>sessionStorage.removeItem(prefix+k)};
}
export function temporaryMode(){
  try{return sessionStorage.getItem('field-temporary')==='yes';}catch{return false;}
}
export function endTemporary(){
  for(const k of Object.keys(sessionStorage))if(k.startsWith('field-temporary:'))sessionStorage.removeItem(k);
  sessionStorage.removeItem('field-temporary');
}
export async function verifyAdmin(client,dialog){
  const api=client.auth.mfa;
  const verified=async()=>requireData(await api.getAuthenticatorAssuranceLevel()).currentLevel==='aal2';
  if(await verified())return;
  const factors=requireData(await api.listFactors());
  let factor=factors.totp.find(f=>f.status==='verified');
  const form=make('form'),info=make('p');
  if(!factor){
    if(factors.all.some(f=>f.status==='verified'))throw Error('Contact your administrator to set up an authenticator app.');
    // Create an enrollment only on explicit request. Never log the secret,
    // write it to a draft or send it to an external QR service.
    const start=make('button','Set up authenticator');
    start.type='button';
    dialog.append(make('p','Admin access requires a second step. Use your own authenticator app.'),start,info);
    await new Promise(resolve=>{start.onclick=resolve;});
    start.disabled=true;
    factor=requireData(await api.enroll({factorType:'totp',issuer:'Site survey'}));
    const img=make('img');img.alt='Scan with your authenticator app';img.width=184;
    img.src=factor.totp.qr_code;
    const manual=make('details');
    manual.append(make('summary','Use setup key instead'),make('code',factor.totp.secret));
    form.append(make('p','Scan this QR code in your authenticator app.'),img,manual);
  }
  const label=make('label','6-digit authenticator code'),code=make('input'),submit=make('button','Verify');
  Object.assign(code,{inputMode:'numeric',pattern:'[0-9]{6}',required:true,maxLength:6,autocomplete:'one-time-code'});
  label.append(code);form.append(label,submit,info);dialog.replaceChildren(form);code.focus();
  await new Promise(resolve=>{
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;
      submit.disabled=true;info.textContent='Checking…';
      try{
        requireData(await api.challengeAndVerify({factorId:factor.id,code:code.value}));
        if(!await verified())throw Error();
        dialog.replaceChildren();resolve();
      }catch{
        code.value='';info.textContent='Could not verify. Check your connection and enter a fresh code.';code.focus();
      }finally{submit.disabled=false;}
    };
  });
}

export function privacyDialog(title){
  const d=make('dialog'),heading=make('h2',title);
  d.className='security-screen';d.setAttribute('aria-label',title);
  d.addEventListener('cancel',e=>e.preventDefault());
  d.append(heading);document.body.append(d);d.showModal();
  d.addEventListener('close',()=>d.remove(),{once:true});
  return d;
}

// Local privacy screen for casual handovers. This does not encrypt browser
// storage or replace separate managed OS accounts on shared machines.
async function pinVerifier(pin,salt){
  const raw=new TextEncoder().encode(pin);
  const material=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveBits']);
  const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),
    iterations:600000,hash:'SHA-256'},material,256);
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
export function screenLock(store){
  const key='privacy-lock-v1',timeout=5*60*1000;
  let last=Date.now(),locked=false,unlocked=Promise.resolve();
  const read=()=>{try{return JSON.parse(store.getItem(key));}catch{return null;}};
  let enabled=!!read();
  function lock(){
    if(locked||!enabled)return;
    locked=true;
    let resume;
    unlocked=new Promise(resolve=>{resume=resolve;});
    const d=privacyDialog('Workspace locked'),form=make('form'),input=make('input'),
      label=make('label','Device PIN'),button=make('button','Unlock'),error=make('p');
    Object.assign(input,{type:'password',inputMode:'numeric',autocomplete:'off',required:true,maxLength:12});
    label.append(input);form.append(label,button,error);d.append(form);input.focus();
    let attempts=0;
    form.onsubmit=async e=>{
      e.preventDefault();if(button.disabled)return;
      button.disabled=true;
      const data=read();
      if(data&&await pinVerifier(input.value,data.salt)===data.verifier){
        last=Date.now();locked=false;d.close();resume();return;
      }
      error.textContent='Check your device PIN and try again.';input.value='';
      setTimeout(()=>{button.disabled=false;input.focus();},Math.min(30000,500*2**attempts++));
    };
  }
  function check(){if(enabled&&Date.now()-last>=timeout)lock();}
  function activity(){check();if(!locked)last=Date.now();}
  for(const type of ['pointerdown','keydown','wheel','pointermove'])window.addEventListener(type,activity,{passive:true});
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  window.addEventListener('storage',e=>{
    if(e.key===store.prefix+key){enabled=!!read();if(enabled)lock();else if(locked)location.reload();}
  });
  setInterval(check,10000);
  if(enabled)lock();
  controls.whenUnlocked=()=>unlocked;
  return controls;
  function controls(){
    const area=make('details');
    area.className='device-privacy';
    area.append(make('summary','Device privacy'));
    const label=make('label',enabled?'Enter your PIN to disable auto-lock':'Choose a 6–12 digit PIN for this browser');
    const input=make('input');
    Object.assign(input,{type:'password',autocomplete:'new-password',inputMode:'numeric',pattern:'[0-9]{6,12}',required:true,maxLength:12});
    const save=make('button',enabled?'Disable auto-lock':'Enable 5-minute auto-lock'),error=make('p');
    const repeat=make('label','Confirm PIN'),confirmation=input.cloneNode();
    repeat.append(confirmation);
    label.append(input);save.type='button';
    save.onclick=async()=>{
      if(!input.reportValidity())return;
      if(!enabled&&input.value!==confirmation.value){
        error.textContent='PINs do not match. Enter the same PIN twice.';confirmation.focus();return;
      }
      save.disabled=true;
      try{
        const old=read(),salt=old?.salt||crypto.randomUUID();
        const verifier=await pinVerifier(input.value,salt);
        input.value='';
        if(old&&old.verifier!==verifier){error.textContent='Incorrect PIN.';return;}
        if(old)store.removeItem(key);else store.setItem(key,JSON.stringify({salt,verifier}));
        enabled=!old;last=Date.now();area.replaceWith(controls());
        if(enabled)lock();
      }catch{error.textContent='Unable to save on this device.';}
      finally{save.disabled=false;}
    };
    if(enabled){
      const now=make('button','Lock now');now.type='button';now.onclick=lock;area.append(now);
    }
    area.append(make('p','Screen privacy only. Keep your PIN safe. Losing it can prevent access to unsynced drafts.'),label,...(enabled?[]:[repeat]),save,error);
    return area;
  };
}
