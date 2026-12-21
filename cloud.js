import {authKey,account,fields,pushRoom,editRecord,acknowledge} from './cloud-store.js';
import {readRooms,decodeDraft} from './survey-storage.js';

const url='https://wbigfnfbsicctulpjawt.supabase.co';
const publishable='sb_publishable_-TaoJsZtS-pgxjn3I69-vQ_iCKFl3NR';
const el=(tag,value,cls)=>{
  const e=document.createElement(tag);
  if(value)e.textContent=value;
  if(cls)e.className=cls;
  return e;
};
const $=id=>document.getElementById(id);
const dialog=$('workspace'),body=$('cloudBody'),badge=$('cloud'),msg=$('cloudMsg');
const note=(text='',bad=false)=>{msg.textContent=text;msg.classList.toggle('bad',bad);};
const hint=text=>el('p',text,'cloud-hint');
function explain(e){
  if(e?.name==='QuotaExceededError')return 'Device storage full. Back up rooms and free space before retrying.';
  if(!navigator.onLine||/fetch|network|timed out|abort/i.test(e?.message))return 'Offline. Saved edits will retry when reconnected.';
  if(e?.status===429||/rate limit/i.test(e?.message))return 'Email limit reached. Use your password or try again later.';
  if(e?.code==='42501'||e?.code==='PGRST301')return 'Access expired or restricted. Check your sign-in.';
  return e?.message||'Connection failed. Please retry.';
}
function button(label,fn,cls){
  const b=el('button',label,cls);
  b.type='button';
  b.onclick=async()=>{
    b.disabled=true;
    try{await fn();}catch(e){note(explain(e),true);}
    finally{b.disabled=false;}
  };
  return b;
}
function field(name,type,auto){
  const wrap=el('label',name),input=el('input');
  input.type=type;input.autocomplete=auto;input.required=true;
  if(type==='password')input.minLength=8;
  wrap.append(input);return wrap;
}
function unwrap(result){
  if(result.error)throw result.error;
  return result.data;
}
export function connect(ctx){
  const {uid,store,firstKey,roomsKey}=ctx;
  const callback=location.hash.includes('access_token=')||location.hash.includes('error_description=');
  const client=window.supabase.createClient(url,publishable,{
    auth:{storageKey:authKey,detectSessionInUrl:callback,flowType:'implicit'},
    global:{fetch:(input,init={})=>{
      if(String(input).includes('/rest/v1/')&&(!uid||account()!==uid))
        return Promise.reject(Error('Account changed. Reload Field Studio.'));
      return fetch(input,{...init,signal:init.signal||AbortSignal.timeout(20000)});
    }}
  });
  const index=()=>readRooms(store.getItem(roomsKey),firstKey).rooms;
  const local=key=>JSON.parse(store.getItem(key));
  const queue=()=>index().filter(r=>local(r.key)?.sync?.pending);
  const guard=()=>{
    if(ctx.busy())throw Error('Finish your current edit first.');
    if(account()!==uid)throw Error('Account changed. Reload Field Studio.');
  };
  let timer,retry,running,again=false,leaving=false,problem='',active=false,epoch=0;
  const conflicts=new Set();
  const show=title=>{
    $('cloudTitle').textContent=title;
    body.replaceChildren();note();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    return ++epoch;
  };
  const paint=()=>{
    if(!uid){badge.textContent='Sign in';return;}
    let n=0;
    try{n=queue().length;}catch{problem='Check your local room storage.';}
    badge.textContent=conflicts.size?'Conflict':problem?'Retry':!navigator.onLine?'Offline':running?'Syncing':n?n+' pending':active?'Synced':'Cloud';
    badge.setAttribute('aria-label','Cloud rooms · '+badge.textContent);
    badge.title=problem||'Cloud rooms · '+badge.textContent;
    badge.classList.toggle('bad',!!problem||!!conflicts.size);
  };
  async function drain(){
    problem='';
    for(const room of queue()){
      if(account()!==uid||leaving||!navigator.onLine)break;
      const record=local(room.key);
      if(!record?.sync?.pending||conflicts.has(room.key))continue;
      try{
        const result=await pushRoom(client,room,record);
        if(!result){conflicts.add(room.key);continue;}
        const before=store.getItem(room.key);
        const updated=acknowledge(JSON.parse(before),record.sync,result);
        if(!updated)continue;
        const after=JSON.stringify(updated);
        store.setItem(room.key,after);
        ctx.acknowledge(room.key,before,after);
        if(updated.sync.pending)again=true;
      }catch(e){problem=explain(e);if(!navigator.onLine)break;}
    }
  }
  function flush(){
    clearTimeout(timer);clearTimeout(retry);
    if(!uid||!active||leaving||!navigator.onLine){paint();return;}
    if(running){again=true;return running;}
    const pass=async()=>{do{again=false;await drain();}while(again&&!leaving);};
    running=(navigator.locks?navigator.locks.request('field-sync-'+uid,pass):pass())
      .catch(e=>{problem=explain(e);}).finally(()=>{
        running=null;paint();
        if(problem&&active&&!leaving)retry=setTimeout(flush,30000);
      });
    paint();return running;
  }
  function schedule(){
    if(!uid)return;
    clearTimeout(timer);paint();timer=setTimeout(flush,1100);
  }
  function reloadAccount(){
    if(leaving)return;
    if(ctx.busy()){
      note('Account changed. Finish or export this edit and reload.',true);
      badge.textContent='Reload';badge.onclick=()=>location.reload();return;
    }
    leaving=true;
    try{sessionStorage.setItem('field-open-cloud','1');}catch{}
    location.reload();
  }
  function login(){
    show('Sign in to Field Studio');
    const form=el('form'),email=field('Work email','email','username'),password=field('Password','password','current-password');
    const submit=el('button','Sign in','primary');
    const address=()=>email.lastChild.value.trim().toLowerCase();
    const link=button('Email me a sign-in link',async()=>{
      if(!email.lastChild.reportValidity())return;
      note('Requesting a secure link…');
      const res=await client.auth.signInWithOtp({email:address(),options:{emailRedirectTo:'https://sunrooof-field-studio.vercel.app/'}});
      if(res.error&&res.error.status===429)throw res.error;
      if(res.error)throw Error('Cannot send a link. Check the approved address, connection and email delivery settings.');
      note('If approved, check your inbox. Open the Supabase link on this device, then set a Field Studio password.');
    });
    form.onsubmit=async e=>{
      e.preventDefault();submit.disabled=true;
      try{
        unwrap(await client.auth.signInWithPassword({email:address(),password:password.lastChild.value}));
        reloadAccount();
      }catch(e){note(explain(e),true);}
      finally{submit.disabled=false;}
    };
    form.append(email,password,submit);
    body.append(hint('First time here? Enter your approved email and use the link below. Your Supabase dashboard password is separate.'),form,link,
      hint('You can also keep drawing offline. Existing rooms stay on this device until you choose to copy them.'));
  }
  function passwordForm(){
    const panel=el('details'),wrap=field('New password','password','new-password');
    const confirm=field('Repeat password','password','new-password');
    const save=button('Save password',async()=>{
      if(!wrap.lastChild.reportValidity()||!confirm.lastChild.reportValidity())return;
      if(wrap.lastChild.value!==confirm.lastChild.value)throw Error('Passwords do not match.');
      unwrap(await client.auth.updateUser({password:wrap.lastChild.value}));
      wrap.lastChild.value=confirm.lastChild.value='';panel.open=false;note('Password updated. Use it on your other devices.');
    },'primary');
    panel.append(el('summary','Set or change password'),hint('Use at least 8 characters.'),wrap,confirm,save);return panel;
  }
  async function signOut(){
    guard();await flush();
    if(queue().length)throw Error('Sync or resolve all pending rooms before signing out.');
    if(!navigator.onLine)throw Error('Reconnect to sign out.');
    leaving=true;
    try{
      unwrap(await client.auth.signOut({scope:'local'}));
      for(const k of Object.keys(localStorage))if(k.startsWith(store.prefix))localStorage.removeItem(k);
      location.reload();
    }catch(e){leaving=false;throw e;}
  }
  function install(name,data,sync=null){
    guard();
    if(!data||!Array.isArray(data.actions)||data.actions.length>2000||typeof name!=='string'||!name.trim()||name.length>64)
      throw Error('Invalid room. Your current drawing is unchanged.');
    const {actions}=decodeDraft(JSON.stringify({actions:data.actions,history:[]}));
    const matched=sync&&index().find(r=>local(r.key)?.sync?.id===sync.id);
    const k=matched?.key||'field-room-'+crypto.randomUUID();
    const prev=store.getItem(k),current=JSON.parse(prev)?.sync;
    if(current?.pending||current?.revision>sync?.revision)throw Error('Local version has changed. Refresh before opening.');
    const value={actions,post:data.post||null,history:[]};
    const raw=sync?JSON.stringify({...value,sync}):editRecord(value,null,uid);
    store.setItem(k,raw);
    try{ctx.open(k,name);}catch(e){if(prev)store.setItem(k,prev);else store.removeItem(k);throw e;}
    dialog.close();schedule();
  }
  async function openRemote(row,version){
    const token=epoch;
    const result=version?await client.from('field_history').select('title,document').eq('room_id',row.id).eq('revision',version).single()
      :await client.from('field_rooms').select(fields+',document').eq('id',row.id).single();
    if(token!==epoch||!dialog.open)return;
    const {id,title,document,revision,mutation}=unwrap(result);
    install(version?(title.slice(0,50)+' · v'+version):title,document,version?null:{id,revision,mutation,pending:false});
  }
  function remoteCard(row){
    const item=el('div',null,'cloud-row');
    const open=button(row.title,()=>openRemote(row),'open-room');
    open.append(el('small','v'+row.revision+' · '+new Date(row.updated_at).toLocaleString()));
    item.append(open);
    if(row.revision>1){
      const more=el('details');
      more.append(el('summary','History'));
      more.ontoggle=async()=>{
        if(!more.open||more.childElementCount>1)return;
        try{
          const entries=unwrap(await client.from('field_history').select('revision,updated_at').eq('room_id',row.id).order('revision',{ascending:false}));
          more.append(hint('Open an earlier version as a separate copy.'));
          for(const v of entries)more.append(button('Copy v'+v.revision+' · '+new Date(v.updated_at).toLocaleString(),()=>openRemote(row,v.revision)));
        }catch(e){note(explain(e),true);}
      };
      item.append(more);
    }
    return item;
  }
  async function listRooms(target,token,offset=0){
    const rows=unwrap(await client.from('field_rooms').select(fields).order('updated_at',{ascending:false}).range(offset,offset+29));
    if(epoch!==token)return;
    if(!offset)target.replaceChildren();
    if(!rows.length&&!offset)target.append(hint('Create a room or copy a device drawing to get started.'));
    for(const row of rows)target.append(remoteCard(row));
    if(rows.length===30){
      const more=button('More rooms',async()=>{await listRooms(target,token,offset+30);more.remove();});
      target.append(more);
    }
  }
  function deviceRooms(){
    const panel=el('details');
    panel.append(el('summary','Copy a room from this device'));
    try{
      for(const r of readRooms(localStorage.getItem(roomsKey),firstKey).rooms){
        if(!localStorage.getItem(r.key))continue;
        panel.append(button('Copy · '+r.name,()=>install(r.name,JSON.parse(localStorage.getItem(r.key)))));
      }
    }catch{panel.append(hint('Check your device room backups.'));}
    return panel.childElementCount>1?panel:null;
  }
  async function dashboard(){
    if(!uid)return login();
    const token=show('Cloud rooms');
    const email=JSON.parse(localStorage.getItem(authKey))?.user?.email;
    const heading=el('div',null,'cloud-head');
    heading.append(el('strong',email),button('Refresh',dashboard));
    body.append(heading);
    const device=deviceRooms();
    if(device)body.append(device);
    const list=el('section');
    body.append(list,passwordForm(),button('Sign out on this device',signOut),hint('Signing out removes synced copies from this device. Guest rooms stay here.'));
    list.append(hint(navigator.onLine?'Checking for updates…':'Offline. Reopen saved rooms from the room menu.'));
    if(!navigator.onLine)return;
    try{
      const staff=unwrap(await client.from('field_staff').select('role').eq('email',email.toLowerCase()).maybeSingle());
      if(token!==epoch)return;
      if(!staff){active=false;throw Error('Staff access unavailable. Check your account with the admin.');}
      active=true;
      await flush();
      if(token!==epoch)return;
      if(problem)note(problem,true);
      for(const k of conflicts){
        const room=index().find(r=>r.key===k);
        if(!room||!local(k)?.sync?.pending){conflicts.delete(k);continue;}
        const warning=el('div',null,'cloud-conflict');
        warning.append(el('strong',room.name+' changed on another device.'),hint('Keep your edits as a new room. The original stays in the cloud.'),
          button('Keep both versions',async()=>{
            guard();
            const before=store.getItem(k),record=JSON.parse(before);
            if(!record?.sync?.pending)return dashboard();
            const raw=editRecord(record,null,uid);
            store.setItem(k,raw);ctx.acknowledge(k,before,raw);
            conflicts.delete(k);await dashboard();
          }));
        list.before(warning);
      }
      await listRooms(list,token);
    }catch(e){
      if(epoch===token){list.replaceChildren(hint('Could not load rooms. Saved local edits are still on this device.'));note(explain(e),true);}
    }
    paint();
  }
  badge.onclick=()=>{
    try{guard();dashboard().catch(e=>note(explain(e),true));}
    catch(e){$('status').textContent=e.message;}
  };
  $('cloudClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{epoch++;});
  window.addEventListener('online',()=>{if(dialog.open&&uid)dashboard().catch(e=>note(explain(e),true));else flush();});
  window.addEventListener('offline',paint);
  document.addEventListener('visibilitychange',()=>{if(uid)flush();});
  window.addEventListener('storage',e=>{if(e.key===authKey&&account()!==uid)reloadAccount();});
  client.auth.onAuthStateChange((event,session)=>{
    if(leaving)return;
    if((event==='SIGNED_IN'&&session?.user.id!==uid)||event==='SIGNED_OUT'&&uid)reloadAccount();
  });
  paint();
  client.auth.getSession().then(({data,error})=>{
    if(leaving)return;
    if(data?.session?.user.id&&data.session.user.id!==uid)return reloadAccount();
    if(error){problem=explain(error);paint();}
    const open=sessionStorage.getItem('field-open-cloud');
    sessionStorage.removeItem('field-open-cloud');
    if(callback&&!data?.session){login();note('Link expired or invalid. Request another link.',true);return;}
    if(!uid)return;
    active=true;
    if(open||callback)dashboard().catch(e=>note(explain(e),true));
    else flush();
  }).catch(e=>{problem=explain(e);paint();});
  return {schedule};
}
