// Each editor owns a scope. A draft gesture must not pop a saved room edit.
export const limit=100;
export class EditHistory {
  past=[];
  future=[];
  clear(){this.past.length=this.future.length=0;}
  push(before){
    this.past.push(before);
    if(this.past.length>limit)this.past.shift();
    this.future.length=0;
  }
  travel(forward,current){
    const [from,to]=forward?[this.future,this.past]:[this.past,this.future];
    if(!from.length)return;
    to.push(current);
    return from.pop();
  }
}

// Intern repeated objects instead of storing up to 100 full copies of a room.
// Leave room for the drawing itself and for other rooms on small devices.
export function packHistory(survey,design,budget=220000){
  for(let n=limit;n>0;n=Math.floor(n/2)){
    const pool=[],ids=new Map();
    const id=item=>{
      const key=JSON.stringify(item);
      if(!ids.has(key)){ids.set(key,pool.length);pool.push(item);}
      return ids.get(key);
    };
    // View changes are saved separately and do not rewrite the room.
    const pack=stack=>stack.filter(entry=>!entry.view).slice(-n).map(entry=>
      ({items:entry.actions.map(id),post:entry.post?id(entry.post):null}));
    const data={pool,past:pack(survey.past),future:pack(survey.future),
      designs:[design.past.slice(-n),design.future.slice(-n)]};
    if(JSON.stringify(data).length<=budget)return data;
  }
}
export function restoreHistory(data,legacy,survey,design){
  survey.clear();design.clear();
  if(data){
    try{
      const item=id=>{
        if(!Number.isInteger(id)||!data.pool[id])throw Error('Bad history');
        return data.pool[id];
      };
      const unpack=list=>list.slice(-limit).map(entry=>{
        if(entry.view&&[0,90,180,270].includes(entry.view.rotation))return {view:entry.view};
        return {actions:entry.items.map(item),post:entry.post==null?null:item(entry.post)};
      });
      const past=unpack(data.past),future=unpack(data.future);
      const [a,b]=data.designs.map(rows=>rows.slice(-limit).filter(d=>d&&d.settings&&Array.isArray(d.settings.regions)));
      if(!Array.isArray(a)||!Array.isArray(b))throw Error('Bad design history');
      survey.past=past;survey.future=future;design.past=a;design.future=b;
      return;
    }catch{/* A broken undo point must never prevent opening the room. */}
  }
  survey.past=legacy.slice(-limit).map(actions=>({actions}));
}

// A retry after a failed write must not create a second undo step.
export function recordCheckpoint(survey,design,before,actions){
  if(JSON.stringify(before.actions)===JSON.stringify(actions))return false;
  survey.push(before);
  design.clear();
  return true;
}

// Keep the measured drawing when the optional undo history cannot fit.
// Only return a new baseline once the storage write has succeeded.
export function writeEdit(survey,design,document,encode,write){
  const timeline=packHistory(survey,design);
  let raw=encode({...document,timeline});
  try{write(raw);}
  catch(error){
    if(!timeline||error.name!=='QuotaExceededError')throw error;
    raw=encode(document);
    write(raw);
  }
  return raw;
}
