// Room storage is scoped to the signed-in account. Guest rooms are never
// uploaded on login. Each local write includes its outbox entry atomically.
export const authKey='field-login-v1';
export function account(){
  try{
    const id=JSON.parse(localStorage.getItem(authKey))?.user?.id;
    if(/^[a-f0-9-]{36}$/i.test(id))return id;
  }catch{}
  return '';
}
export function workspace(uid){
  const prefix=uid?'field-account:'+uid+':':'';
  return {
    prefix,
    getItem:k=>localStorage.getItem(prefix+k),
    setItem(k,v){
      if(uid && account()!==uid)throw Error('Session changed. Export your drawing before reloading.');
      localStorage.setItem(prefix+k,v);
    },
    removeItem:k=>localStorage.removeItem(prefix+k)
  };
}
export function editRecord(data,base,uid){
  const record={actions:data.actions,history:data.history||[]};
  if(data.post)record.post=data.post;
  if(uid)record.sync={id:base?.id||crypto.randomUUID(),revision:base?.revision||0,
    mutation:crypto.randomUUID(),pending:true};
  return JSON.stringify(record);
}
export function acknowledge(local,sent,remote){
  if(!local?.sync||local.sync.id!==sent.id||remote.mutation!==sent.mutation||
    local.sync.revision!==sent.revision||remote.revision!==sent.revision+1)return null;
  return {...local,sync:{...local.sync,revision:remote.revision,pending:local.sync.mutation!==sent.mutation}};
}
export const fields='id,title,revision,mutation,updated_at,designer';
export async function pushRoom(client,room,record){
  const {id,revision,mutation}=record.sync;
  const document={actions:record.actions,post:record.post||null};
  if(new Blob([JSON.stringify(document)]).size>2000000)throw Error('Drawing exceeds 2 MB. Download a backup.');
  const change={title:room.name,document,mutation};
  const table=()=>client.from('field_rooms');
  const write=revision?table().update({...change,revision:revision+1}).eq('id',id).eq('revision',revision)
    :table().insert({...change,id});
  const result=await write.select(fields).maybeSingle();
  if(result.data)return result.data;
  if(result.error && !['23505','40001'].includes(result.error.code))throw result.error;
  // A timed-out save may already have committed. Only accept our own write.
  const check=await table().select(fields).eq('id',id).maybeSingle();
  if(check.error)throw check.error;
  if(check.data?.mutation===mutation)return check.data;
  if(!check.data)throw Error('Room unavailable. Check your access.');
  return null;
}
