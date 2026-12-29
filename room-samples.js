// Keep decoded sources across previews, but give each scene its own GPU maps.
// Only use same-origin assets. A missing sample falls back to the drawn finish.
export const samples=new Map();
const pending=new Map();
export async function prepareFinishes(objects){
  const names=['oak_wood_planks','white_plaster_02','white_oak_veneer','interior_tiles','Marble001'];
  if(objects.some(o=>o.kind==='Window'))names.push('sunny_vondelpark','rough_linen');
  const loading=names.map(name=>{
    if(samples.has(name)||!Image.prototype.decode)return;
    if(!pending.has(name)){
      const img=new Image();
      img.src=new URL('finishes/'+name+'.webp',import.meta.url).href;
      pending.set(name,img.decode().then(()=>samples.set(name,img),()=>{}).finally(()=>pending.delete(name)));
    }
    return pending.get(name);
  });
  let timeout;
  await Promise.race([Promise.all(loading),new Promise(resolve=>{timeout=setTimeout(resolve,1500);})]);
  clearTimeout(timeout);
}
