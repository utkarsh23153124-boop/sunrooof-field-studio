// Keep binary data outside room JSON, undo history, customer links and the SW cache.
export const partSize=4*1024*1024, maxBytes=250*1024*1024;
let database;
function open(){
  if(!database)database=new Promise((resolve,reject)=>{
    const req=indexedDB.open('field-site-media',1);
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('items',{keyPath:'id'});
      store.createIndex('room',['owner','room_id']);
      store.createIndex('owner','owner');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  }).catch(error=>{database=null;throw error;});
  return database;
}
async function transaction(write,run){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('items',write?'readwrite':'readonly');
    // A request's error bubbles before tx.error is set. Wait for rollback
    // so callers can safely retry and always receive a real error.
    tx.onabort=()=>reject(tx.error||new DOMException('Site media transaction aborted','AbortError'));
    tx.oncomplete=()=>resolve(result?.result);
    let result;
    try{result=run(tx.objectStore('items'));}catch(e){tx.abort();reject(e);}
  });
}
export const rowsFor=(owner,room)=>transaction(false,s=>room?s.index('room').getAll([owner,room]):s.index('owner').getAll(owner));
export const deviceFileCount=key=>transaction(false,s=>s.index('room').count(['',key])).catch(()=>0);
export const pendingCount=owner=>transaction(false,s=>s.index('owner').count(owner));
export const saveLocal=item=>transaction(true,s=>s.put(item));
const clearLocal=id=>transaction(true,s=>s.delete(id));
// An in-flight chunk acknowledgement must never re-create a moved queue item.
const withMediaLock=(owner,run)=>navigator.locks?navigator.locks.request('field-media-'+owner,run):run();
// For explicit device removal only. Never enumerate blobs or affect guest files.
// A changed queue or workspace cancels the removal, including on another tab.
export const pendingMediaIds=owner=>transaction(false,s=>s.index('owner').getAllKeys(owner));
export async function removeReviewedMedia(owner,ids,stillCurrent){
  if(!owner||!Array.isArray(ids))throw Error('Check the account and pending uploads.');
  return withMediaLock(owner,async()=>{
    let removed=false;
    await transaction(true,store=>{
      const read=store.index('owner').getAllKeys(owner);
      read.onsuccess=()=>{
        const actual=read.result;
        if(ids.length!==actual.length||actual.some((id,i)=>id!==ids[i])||!stillCurrent())return;
        for(const id of actual)store.delete(id);
        removed=true;
      };
    });
    return removed;
  });
}
export async function relinkPending(owner,source,destination){
  if(!owner||!source||!destination||source===destination)throw Error('Invalid site media transfer.');
  // Only pending rows live here for signed-in users. A retry after a crash
  // finds an empty source. Never reuse an upload path or its chunk receipts.
  return withMediaLock(owner,()=>transaction(true,store=>{
    const read=store.index('room').getAll([owner,source]);
    read.onsuccess=()=>{
      for(const row of read.result){
        store.delete(row.id);
        store.add({...row,id:crypto.randomUUID(),room_id:destination,hashes:[]});
      }
    };
  }));
}
export async function copyMedia(source,owner,room){
  const rows=await rowsFor('',source);
  await transaction(true,s=>{
    for(const item of rows)s.add({...item,owner,room_id:room,id:crypto.randomUUID()});
  });
}
export async function digest(blob){
  const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
const path=(item,i)=>[item.room_id,item.owner||item.created_by,item.id,i].join('/');
export async function upload(item,remote,progress=()=>{}){
  const check=()=>{if(remote.paused?.())throw Error('Uploads paused');};
  check();
  const {owner,blob,...record}=item;
  // A truncated local file can still produce a valid hash for the short
  // chunk. Do not send it or allow the outbox to delete the original.
  if(!Number.isSafeInteger(record.bytes)||record.bytes<0||record.bytes>maxBytes||
     (blob?.size??0)!==record.bytes||(!record.bytes&&record.kind&&record.kind!=='note'))
    throw Error('Incomplete file. Keep the original.');
  const hashes=[];
  for(let i=0;i*partSize<record.bytes;i++){
    const chunk=blob.slice(i*partSize,(i+1)*partSize,'application/octet-stream');
    const hash=await digest(chunk);
    if(hash!==item.hashes?.[i]){
      const key=path(item,i);
      check();
      try{await remote.put(key,chunk);}
      catch(error){
        if(!/duplicate|already exists|conflict/i.test(error.message)&&Number(error.statusCode)!==409)throw error;
        if(await digest(await remote.get(key))!==hash)throw Error('Site file changed. Keep the original.');
      }
      await progress([...hashes,hash]);
    }
    hashes.push(hash);
  }
  check();
  try{await remote.publish({...record,hashes});}
  catch(error){
    if(error.code!=='23505')throw error;
    const existing=await remote.find(record.id);
    // All text notes have the same empty hash list. Match their actual
    // content and attachment as well before acknowledging a lost response.
    if(!existing||existing.created_by!==owner||
      ['id','room_id','target','label','position','fingerprint','kind','note','mime','bytes']
        .some(key=>existing[key]!==record[key])||
      JSON.stringify(existing.hashes)!==JSON.stringify(hashes))throw error;
  }
  return {...record,hashes,created_by:owner};
}
export async function download(item,remote,progress){
  const chunks=[];
  for(let i=0;i<item.hashes.length;i++){
    const part=await remote.get(path(item,i));
    if(await digest(part)!==item.hashes[i])throw Error('Incomplete file');
    chunks.push(part);
    progress?.(Math.round(chunks.length/item.hashes.length*100));
  }
  const file=new Blob(chunks,{type:item.mime});
  if(file.size!==item.bytes)throw Error('Incomplete file');
  return file;
}
export function mergeMedia(...lists){
  const all=new Map();
  for(const list of lists)for(const row of list)all.set(row.id,row);
  return [...all.values()].sort((a,b)=>b.captured_at.localeCompare(a.captured_at));
}

// A list request can snapshot the server before publish but read IndexedDB
// after the outbox deletes the file. Keep receipts only for overlapping reads.
export function mediaReader(owner,list,local=rowsFor){
  const active=new Set();
  function sent(row){
    for(const request of active)if(request.id===row.room_id&&row.created_by===owner)
      request.receipts.set(row.id,row);
  }
  async function read(id,update){
    if(!owner)return update(await local(owner,id),false,false);
    const request={id,receipts:new Map()};
    active.add(request);
    try{
      const pending=await local(owner,id);
      update(mergeMedia(pending,request.receipts.values()),true,false);
      let shared=[],failed=false;
      try{shared=await list(id);}catch{failed=true;}
      const remaining=await local(owner,id);
      update(mergeMedia(remaining,request.receipts.values(),shared),false,failed);
    }finally{active.delete(request);}
  }
  return {read,sent};
}

export function createOutbox(owner,remote,changed){
  let running=false,again=false,timer,delay=15000;
  async function flush(){
    if(!owner||!remote()||remote().paused?.()||!navigator.onLine)return;
    if(running){again=true;return;}
    running=true;
    clearTimeout(timer);
    let failed=false;
    try{
      await withMediaLock(owner,async()=>{
        for(const item of await rowsFor(owner)){
          const endpoint=remote();
          if(!endpoint||endpoint.paused?.())break;
          endpoint.fileProgress?.(item.id,'attempt');
          try{
            const record=await upload(item,endpoint,async hashes=>{
              item.hashes=hashes;
              await saveLocal(item);
              changed(item,'sending');
            });
            await clearLocal(item.id);
            endpoint.fileProgress?.(item.id,'sent');
            changed(record,'sent');
          }catch{
            endpoint.fileProgress?.(item.id,'pending');
            changed(item,'pending');
            if(endpoint.paused?.())break;
            failed=true;
          }
        }
      });
    }catch{failed=true;}
    finally{
      running=false;
      if(again){again=false;void flush();}
      else if(failed){timer=setTimeout(flush,delay);delay=Math.min(300000,2*delay);}
      else delay=15000;
    }
  }
  return flush;
}
