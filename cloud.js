import {pendingCount,deviceFileCount,copyMedia,relinkPending} from './media-store.js';
import {authKey,account,fields,pushRoom,editRecord,forkRecord,acknowledge,outbox,documentActions,receiptOnly} from './cloud-store.js';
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
  const emailReturn=callback&&location.hash.includes('access_token=');
  const client=window.supabase.createClient(url,publishable,{
    auth:{storageKey:authKey,detectSessionInUrl:callback,flowType:'implicit'},
    global:{fetch:(input,init={})=>{
      if(/\/(rest|storage)\/v1\//.test(String(input))&&(!uid||account()!==uid))
        return Promise.reject(Error('Account changed. Reload Field Studio.'));
      return fetch(input,{...init,signal:init.signal||AbortSignal.timeout(20000)});
    }}
  });
  let role='',pendingFiles=0;
  async function countFiles(){
    pendingFiles=await pendingCount(uid).catch(()=>0);
    paint();
  }
  const media={
    countFiles,
    async role(){
      const email=JSON.parse(localStorage.getItem(authKey))?.user?.email;
      const staff=unwrap(await client.from('field_staff').select('role').eq('email',email.toLowerCase()).maybeSingle());
      role=staff?.role||'';
      if(!role)throw Error('Check staff access.');
      store.setItem('site-role',role);
      return role;
    },
    async list(id){
      const rows=[];
      for(;;){
        const page=unwrap(await client.from('field_media').select('*').eq('room_id',id)
          .order('created_at',{ascending:false}).order('id').range(rows.length,rows.length+99));
        rows.push(...page);
        if(page.length<100)return rows;
      }
    },
    async find(id){return unwrap(await client.from('field_media').select('*').eq('id',id).single());},
    async put(path,blob){
      const room=findRecord(path.split('/')[0]);
      if(!room||local(room.key)?.sync?.pending)throw Error('Waiting for room sync.');
      return unwrap(await client.storage.from('field-media').upload(path,blob,{contentType:'application/octet-stream'}));
    },
    async get(path){return unwrap(await client.storage.from('field-media').download(path));},
    async publish(record){
      const room=findRecord(record.room_id);
      if(!room||local(room.key)?.sync?.pending)throw Error('Waiting for room sync.');
      unwrap(await client.from('field_media').insert(record));
    }
  };
  const index=()=>readRooms(store.getItem(roomsKey),firstKey).rooms;
  const local=key=>JSON.parse(store.getItem(key));
  const scan=()=>outbox(index(),local);
  function findRecord(id){
    return index().find(room=>{
      try{return local(room.key)?.sync?.id===id;}catch{return false;}
    });
  }
  const guard=()=>{
    if(ctx.busy())throw Error('Finish your current edit first.');
    if(account()!==uid)throw Error('Account changed. Reload Field Studio.');
  };
  let timer,retry,running,accountChanged=false,again=false,leaving=false,problem='',active=false,epoch=0;
  const conflicts=new Set(),rejected=new Map();
  let verified='',newer=null,checking=false,request=0;
  const stamp=s=>s?[s.id,s.revision,s.mutation].join('/'):'';
  const currentSync=()=>local(ctx.current())?.sync;
  const changed='Room changed. Open the latest version before exporting.';
  function updateNeeded(row){
    if(!row)return false;
    try{const sync=currentSync();return row.id===sync?.id&&row.revision>sync.revision;}
    catch{return false;}
  }
  const show=title=>{
    $('cloudTitle').textContent=title;
    body.replaceChildren();note();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    return ++epoch;
  };
  const paint=()=>{
    if(accountChanged)return;
    if(!uid){badge.textContent='Sign in';return;}
    let n=0,damaged=[],failure=false,sync;
    try{
      const scanResult=scan();
      n=scanResult.pending.length;damaged=scanResult.damaged;
      failure=ctx.localProblem();
      sync=currentSync();
    }catch{failure=true;}
    const stale=newer&&sync&&newer.id===sync.id&&newer.revision>sync.revision;
    const issue=failure?'Check the local save before leaving.':stale?changed:problem||
      (damaged.length?'Check saved data for '+damaged.map(r=>r.name).join(', '):'');
    badge.textContent=failure?'Not saved':conflicts.size?'Conflict':stale?'Update':!navigator.onLine?'Offline':
      rejected.size?'Check room':problem?'Retry':running?'Syncing':n?n+' pending':pendingFiles?pendingFiles+' files pending':damaged.length?'Check rooms':checking?'Checking':
      active&&sync&&stamp(sync)===verified?'Synced':'Cloud';
    badge.setAttribute('aria-label','Cloud rooms · '+badge.textContent);
    badge.title=issue||'Cloud rooms · '+badge.textContent;
    badge.classList.toggle('bad',!!issue||!!conflicts.size);
  };
  async function drain(){
    problem='';
    for(const room of scan().pending){
      if(account()!==uid||leaving||!navigator.onLine)break;
      let record;
      try{
        record=local(room.key);
        if(!record?.sync?.pending||conflicts.has(room.key))continue;
        if(rejected.get(room.key)?.mutation===record.sync.mutation)continue;
        rejected.delete(room.key);
        if(record.sync.mediaSource){
          await relinkPending(uid,record.sync.mediaSource,record.sync.id);
          if(account()!==uid||leaving||!navigator.onLine)break;
          if(local(room.key)?.sync?.mutation!==record.sync.mutation){again=true;continue;}
        }
        const result=await pushRoom(client,room,record);
        if(!result){conflicts.add(room.key);continue;}
        const before=store.getItem(room.key);
        const updated=acknowledge(JSON.parse(before),record.sync,result);
        if(!updated)continue;
        const after=JSON.stringify(updated);
        store.setItem(room.key,after);
        ctx.acknowledge(room.key,before,after);
        if(!updated.sync.pending&&room.key===ctx.current()){
          verified=stamp(updated.sync);newer=null;
        }
        if(updated.sync.pending)again=true;
      }catch(e){
        if(record&&['23514','TOO_LARGE','22001','INVALID_DRAFT'].includes(e.code)){
          rejected.set(room.key,{mutation:record.sync.mutation,message:explain(e)});
        }else problem=explain(e);
        if(!navigator.onLine)break;
      }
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
  // Verify the open room independently of the upload queue. Only clean,
  // idle surveys can be replaced automatically. Never replace an open editor.
  async function verify(auto=false){
    const seq=++request,k=ctx.current();
    checking=true;paint();
    try{
      if(!navigator.onLine||leaving||!active)return;
      const sync=currentSync();
      if(!sync||sync.pending||ctx.localProblem())return;
      const row=unwrap(await client.from('field_rooms').select(fields).eq('id',sync.id).maybeSingle());
      if(seq!==request||k!==ctx.current()||stamp(sync)!==stamp(currentSync())||leaving)return;
      if(!row)throw Error('Room unavailable. Check access before exporting.');
      if(row.revision===sync.revision&&row.mutation===sync.mutation){
        verified=stamp(sync);newer=null;return verified;
      }
      verified='';newer=row;
      if(!updateNeeded(row))throw Error(changed);
      if(auto&&!ctx.busy()&&ctx.canUpdate()){
        const full=unwrap(await client.from('field_rooms').select(fields+',document').eq('id',sync.id).single());
        if(seq!==request||k!==ctx.current()||stamp(sync)!==stamp(currentSync())||leaving||
          ctx.busy()||!ctx.canUpdate()||full.revision<row.revision)return;
        install(full.title,full.document,{id:full.id,revision:full.revision,mutation:full.mutation,pending:false},true);
      }
    }catch(e){
      if(seq===request){verified='';problem=explain(e);}
    }finally{if(seq===request){checking=false;paint();}}
  }
  async function refresh(){
    if(!uid||!active||leaving)return;
    verified='';
    await flush();
    await verify(true);
  }
  async function checkExport(){
    guard();
    const k=ctx.current(),start=currentSync();
    if(!start||ctx.localProblem())throw Error('Check the local save before exporting.');
    const ensureCurrent=()=>{
      guard();
      if(k!==ctx.current()||ctx.localProblem()||start.mutation!==currentSync()?.mutation||
        start.id!==currentSync()?.id)throw Error(changed);
      if(conflicts.has(k)||updateNeeded(newer))throw Error('Newer drawing available. Open Cloud rooms and select the latest version.');
    };
    ensureCurrent();
    if(navigator.onLine){
      if(!active)throw Error('Check your account in Cloud rooms before exporting.');
      await flush();ensureCurrent();
      if(currentSync().pending)throw Error('Upload pending. Check Cloud rooms before exporting.');
      const checked=await verify();
      ensureCurrent();
      if(!checked||checked!==stamp(currentSync()))throw Error(problem||changed);
    }
    const sync=currentSync(),offline=!navigator.onLine;
    return {label:(offline?'DRAFT - OFFLINE / UNVERIFIED':'Cloud')+' / '+sync.id.slice(0,8)+' / v'+sync.revision,
      validate:ensureCurrent};
  }
  function reloadAccount(){
    if(leaving)return;
    if(ctx.busy()||ctx.editing()){
      accountChanged=true;
      badge.setAttribute('aria-label','Account changed. Reload after saving.');
      note('Account changed. Finish or export this edit and reload.',true);
      badge.textContent='Reload';badge.onclick=()=>location.reload();return;
    }
    leaving=true;
    try{sessionStorage.setItem('field-open-cloud',emailReturn?'email':'1');}catch{}
    location.reload();
  }
  function login(){
    const token=show('Sign in to Field Studio');
    const form=el('form'),email=field('Work email','email','username'),password=field('Password','password','current-password');
    const submit=el('button','Sign in','primary');
    const address=()=>email.lastChild.value.trim().toLowerCase();
    const link=el('button','Email me a sign-in link'),reset=el('button','Forgot password?');
    link.type=reset.type='button';
    const again=hint('');
    const pauseKey='field-email-wait';
    let until=0,busy=false,timer;
    try{until=Math.min(Date.now()+60000,Number(localStorage.getItem(pauseKey))||0);}catch{}
    const refresh=()=>{
      clearTimeout(timer);
      if(token!==epoch)return;
      const seconds=Math.ceil((until-Date.now())/1000);
      submit.disabled=busy;email.lastChild.readOnly=busy;
      link.disabled=reset.disabled=busy||seconds>0;
      again.hidden=seconds<=0;
      if(seconds>0){
        again.textContent='You can request another email in '+seconds+' s.';
        timer=setTimeout(refresh,1000);
      }
    };
    const pause=()=>{
      until=Date.now()+60000;
      try{localStorage.setItem(pauseKey,String(until));}catch{}
    };
    const send=async recovery=>{
      if(busy||!email.lastChild.reportValidity())return;
      if(!navigator.onLine){note('Connect to the internet to request an email.',true);return;}
      const to=address();
      const site='https://sunrooof-field-studio.vercel.app/';
      busy=true;refresh();note('Requesting email…');
      try{
        const res=recovery?await client.auth.resetPasswordForEmail(to,{redirectTo:site}):
          await client.auth.signInWithOtp({email:to,options:{emailRedirectTo:site}});
        unwrap(res);
        pause();
        if(token!==epoch)return;
        const subject=recovery?'Reset Password':'Magic Link or Confirm your email address';
        note('Request accepted for '+to+'. Look for Supabase Auth in Inbox or Spam ('+subject+'). Open the newest link in this browser. Use it only once.');
      }catch(e){
        if(token!==epoch)return;
        if(e.status===429){
          pause();note('Too many email requests. Check your latest email or sign in with your password. If the limit continues, try again later.',true);
        }else note(e.code==='email_address_not_authorized'?'Email delivery is restricted. Ask your admin to check mail settings.':
          'Could not request an email. Check your work email and internet connection.',true);
      }finally{busy=false;refresh();}
    };
    link.onclick=()=>send(false);
    reset.onclick=()=>{
      if(!email.lastChild.reportValidity())return;
      if(confirm('Send a password reset link to '+address()+'?'))send(true);
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      busy=true;refresh();
      try{
        unwrap(await client.auth.signInWithPassword({email:address(),password:password.lastChild.value}));
        reloadAccount();
      }catch(e){
        if(token===epoch)note(e.code==='invalid_credentials'||e.code==='email_not_confirmed'||/invalid login credentials/i.test(e.message)?
          'Check your work email and Field Studio password. First time? Use the email link below. To set a new password, tap Forgot password.':
          !navigator.onLine?'Connect to the internet to sign in.':explain(e),true);
      }finally{busy=false;refresh();}
    };
    form.append(email,password,submit);
    body.append(hint('Use your Field Studio password. First time? Enter only your work email and tap Email me a sign-in link.'),form,link,reset,again,
      hint('Your drawings stay on this device until you choose to copy them to Cloud rooms.'));
    refresh();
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
    guard();
    if(navigator.onLine)await flush();
    guard();
    let warning='',backups=[];
    try{
      const {pending,damaged}=scan();
      backups=pending;
      if(pending.length||damaged.length)warning='Some rooms are pending or unreadable. Signing out will remove their device copies. Back up your work first.';
    }catch{warning='Room storage is unreadable. Signing out removes the device copies.';}
    if(await pendingCount(uid).catch(()=>0))warning+=' Site files are still on this device. Reconnect and finish uploading before signing out.';
    if(!navigator.onLine)warning+=' Offline sign-out only removes this browser session. It cannot revoke the server session.';
    if(!warning)return endSession();
    show('Sign out on this device?');
    body.append(hint(warning),hint('Cloud versions and guest drawings stay unchanged.'));
    for(const r of backups)body.append(button('Back up · '+r.name,()=>{
      guard();ctx.backup(r.name,local(r.key));
    }));
    body.append(button('Cancel',dashboard),button('Remove local copies and sign out',endSession));
  }
  async function endSession(){
    guard();
    leaving=true;clearTimeout(timer);clearTimeout(retry);
    const copies=Object.keys(localStorage).filter(k=>k.startsWith(store.prefix)).map(k=>[k,localStorage.getItem(k)]);
    try{
      if(navigator.onLine)unwrap(await client.auth.signOut({scope:'local'}));
      else{
        localStorage.removeItem(authKey);
        localStorage.removeItem(authKey+'-code-verifier');
        localStorage.removeItem(authKey+'-user');
      }
      // Preserve the entire workspace if another tab saved during logout.
      if(copies.every(([k,v])=>localStorage.getItem(k)===v))
        for(const [k] of copies)localStorage.removeItem(k);
      location.reload();
    }catch(e){leaving=false;throw e;}
  }
  function install(name,data,sync=null,quiet=false){
    guard();
    if(!data||!Array.isArray(data.actions)||data.actions.length>2000||typeof name!=='string'||!name.trim()||name.length>64)
      throw Error('Invalid room. Your current drawing is unchanged.');
    const {actions}=decodeDraft(JSON.stringify({actions:documentActions(data),history:[]}));
    if(sync&&scan().pending.some(room=>local(room.key)?.sync?.mediaSource===sync.id))
      throw Error('Finish syncing the new room before opening the original.');
    const matched=sync&&findRecord(sync.id);
    const k=matched?.key||'field-room-'+crypto.randomUUID();
    const prev=store.getItem(k),current=JSON.parse(prev)?.sync;
    if(current?.pending||current?.revision>sync?.revision)throw Error('Local version has changed. Refresh before opening.');
    if(current&&stamp(current)===stamp(sync)){
      // Identical server revision. Preserve local undo and recovery data.
      verified=stamp(sync);newer=null;
      if(k!==ctx.current()||ctx.localProblem())ctx.open(k,name);
      if(!quiet)dialog.close();
      paint();return;
    }
    const value={actions,post:data.post||null,history:[]};
    const raw=sync?JSON.stringify({...value,sync}):editRecord(value,null,uid);
    store.setItem(k,raw);
    try{ctx.open(k,name);}catch(e){if(prev)store.setItem(k,prev);else store.removeItem(k);throw e;}
    verified=stamp(sync);newer=null;
    if(!quiet)dialog.close();
    schedule();
    return JSON.parse(raw).sync.id;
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
    if(row.designer)open.append(el('small','Designer · '+row.designer));
    if(role==='admin'){
      const panel=el('details'),email=field('Designer email','email','off');
      email.lastChild.required=false;
      email.lastChild.value=row.designer||'';
      panel.append(el('summary','Assign designer'),email,hint('Clear the email to remove access.'),button('Save assignment',async()=>{
        guard();
        const designer=email.lastChild.value.trim().toLowerCase()||null;
        if(!email.lastChild.reportValidity()||designer===row.designer)return;
        const localRoom=findRecord(row.id);
        if(localRoom&&local(localRoom.key)?.sync?.pending)throw Error('Sync this room first.');
        if(!confirm((designer?'Share this drawing and private site files with '+designer:'Remove the designer')+' for '+row.title+'?'))return;
        unwrap(await client.from('field_rooms').update({designer,revision:row.revision+1,mutation:crypto.randomUUID()})
          .eq('id',row.id).eq('revision',row.revision).select('id').single());
        await dashboard();
      }));
      item.append(panel);
    }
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
        panel.append(button('Copy · '+r.name,async()=>{
          const files=['admin','surveyor'].includes(role)&&await deviceFileCount(r.key);
          const include=files&&confirm('Include '+files+' private site files with this room? Cancel copies just the drawing.');
          const id=install(r.name,JSON.parse(localStorage.getItem(r.key)));
          if(include){
            try{await copyMedia(r.key,uid,id);countFiles();ctx.syncMedia();}
            catch{alert('Drawing copied. Site files stayed in the original device room. Check device space.');}
          }
        }));
      }
    }catch{panel.append(hint('Check your device room backups.'));}
    return panel.childElementCount>1?panel:null;
  }
  async function dashboard(setup=false){
    if(!uid)return login();
    const token=show('Cloud rooms');
    const email=JSON.parse(localStorage.getItem(authKey))?.user?.email;
    const heading=el('div',null,'cloud-head');
    heading.append(el('strong',email),button('Refresh',dashboard));
    body.append(heading);
    const device=deviceRooms();
    if(device)body.append(device);
    const list=el('section');
    const passwordPanel=passwordForm();
    if(setup===true){
      passwordPanel.open=true;
      heading.after(passwordPanel);
      note('Signed in. Set a Field Studio password here to sign in without email next time.');
    }
    body.append(list,...(setup===true?[]:[passwordPanel]),button('Sign out on this device',signOut),hint('Signing out removes synced copies from this device. Guest rooms stay here.'));
    list.append(hint(navigator.onLine?'Checking for updates…':'Offline. Reopen saved rooms from the room menu.'));
    if(!navigator.onLine)return;
    try{
      const staff=unwrap(await client.from('field_staff').select('role').eq('email',email.toLowerCase()).maybeSingle());
      if(token!==epoch)return;
      if(!staff){active=false;verified='';throw Error('Staff access unavailable. Check your account with the admin.');}
      role=staff.role;
      if(pendingFiles)list.before(button('Retry site uploads · '+pendingFiles,()=>ctx.syncMedia()));
      heading.append(el('small',' · '+({admin:'Admin',surveyor:'Site survey',designer:'Designer review'})[role]));
      if(staff.role==='admin'){
        const panel=el('details'),link=el('input'),result=el('div');
        link.type='url';link.placeholder='Paste quotation link';link.setAttribute('aria-label',link.placeholder);
        panel.append(el('summary','Manage a quotation link'),link,button('Check link',async()=>{
          result.replaceChildren();
          let u;
          try{u=new URL(link.value);}catch{}
          if(u?.origin!==location.origin||!/^\/quotation\/[a-f0-9-]{36}$/.test(u.pathname))throw Error('Paste a Field Studio quotation link.');
          const info=await proposals({action:'info',id:u.pathname.split('/').pop()});
          if(token!==epoch)return;
          const label=info.name+' · '+info.date+' · v'+info.version;
          result.append(el('p',label),button('Disable this link',async()=>{
            if(!confirm('Disable the link for '+label+'?'))return;
            await proposals({action:'disable',id:info.id,version:info.version});
            result.replaceChildren(hint('Link disabled.'));
          }));
        }),result);
        link.oninput=()=>result.replaceChildren();
        list.before(panel);
      }
      active=true;
      await flush();
      if(token!==epoch)return;
      await verify(true);
      if(token!==epoch)return;
      if(problem)note(problem,true);
      if(updateNeeded(newer)){
        const latest=newer;
        list.before(button('Open latest · '+latest.title+' v'+latest.revision,()=>openRemote(latest),'primary'));
      }
      for(const r of scan().damaged)list.before(hint(r.name+' could not be read. Its device copy was kept. Other rooms can still sync.'));
      for(const [key,item] of rejected)list.before(hint((index().find(r=>r.key===key)?.name||'Room')+' · '+item.message));
      for(const k of conflicts){
        const room=index().find(r=>r.key===k);
        if(!room||!scan().pending.some(r=>r.key===k)){conflicts.delete(k);continue;}
        const warning=el('div',null,'cloud-conflict');
        warning.append(el('strong',room.name+' changed on another device.'),hint('Keep your edits as a new room. The original stays in the cloud.'),
          button('Keep both versions',async()=>{
            guard();
            const before=store.getItem(k),record=JSON.parse(before);
            if(!record?.sync?.pending)return dashboard();
            const raw=forkRecord(record,uid);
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
  dialog.addEventListener('close',()=>{
    epoch++;
    body.querySelectorAll('input[type=password]').forEach(input=>{input.value='';});
  });
  window.addEventListener('online',()=>{if(dialog.open&&uid)dashboard().catch(e=>note(explain(e),true));else refresh();});
  window.addEventListener('offline',paint);
  document.addEventListener('visibilitychange',()=>{
    if(!uid)return;
    if(document.hidden)flush();else refresh();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  window.addEventListener('storage',e=>{
    if(e.key===authKey&&account()!==uid)return reloadAccount();
    if(!uid||e.key!==store.prefix+ctx.current())return;
    // paint reconciles receipts through localProblem. Only trust a
    // successful receipt for the edit that is open in this tab.
    if(receiptOnly(e.oldValue,e.newValue)&&!ctx.localProblem()){
      const sync=currentSync();
      if(sync&&!sync.pending)verified=stamp(sync);
    }
    paint();
  });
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
    if(callback&&!data?.session){login();note('This link has expired or was already used. Enter your work email and request a new link.',true);return;}
    if(!uid)return;
    active=true;
    if(open||callback)dashboard(open==='email'||emailReturn).catch(e=>note(explain(e),true));
    else refresh();
  }).catch(e=>{problem=explain(e);paint();});
  async function quotationFile(){
    guard();
    const session=unwrap(await client.auth.getSession()).session;
    if(!session||session.user.id!==uid)throw Error('Sign in to the admin workspace to load rates.');
    const response=await fetch('/api/quotation',{cache:'no-store',redirect:'error',
      headers:{Authorization:'Bearer '+session.access_token},signal:AbortSignal.timeout(15000)});
    guard();
    if(!response.ok)throw Error(response.status===403?'Quotation rates are restricted to the admin.':
      response.status===401?'Sign in again to load rates.':'Rates unavailable. Reconnect or select the approved PRE file.');
    return response.text();
  }
  async function verifyRooms(refs){
    guard();
    if(!refs.length)return;
    if(refs.some(s=>!s?.id||s.pending))throw Error('Open Cloud rooms and sync the selected rooms first.');
    const rows=unwrap(await client.from('field_rooms').select(fields).in('id',refs.map(s=>s.id)));
    guard();
    if(refs.some(s=>!rows.some(r=>r.id===s.id&&r.revision===s.revision&&r.mutation===s.mutation)))
      throw Error('A room changed. Open the latest version in Cloud rooms.');
  }
  async function proposals(data){
    guard();
    const session=unwrap(await client.auth.getSession()).session;
    if(!session||session.user.id!==uid)throw Error('Sign in again to manage links.');
    const response=await fetch('/api/proposals',{method:'POST',cache:'no-store',redirect:'error',
      headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
    const body=await response.json().catch(()=>({}));
    guard();
    if(!response.ok)throw Object.assign(Error(body.error||(response.status===404?'Link not found. Check the full link.':response.status===413?'Too many plans. Select fewer rooms.':
      response.status===403?'Only the admin who created this link can change it.':'Could not save the link. Check your connection and try again.')),{status:response.status});
    return body;
  }
  return {media,schedule,paint,refresh,checkExport,quotationFile,verifyRooms,proposals};
}
