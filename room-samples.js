// Same-origin, offline-capable sources. Only decode finishes the room uses.
export const samples=new Map();
const pending=new Map();
export async function loadSample(name){
  if(samples.has(name)||!Image.prototype.decode)return;
  if(!pending.has(name)){
    const img=new Image();
    img.src=new URL('finishes/'+name+'.webp',import.meta.url).href;
    pending.set(name,img.decode().then(()=>{samples.set(name,img);},()=>{}).finally(()=>pending.delete(name)));
  }
  await pending.get(name);
}
export async function prepareFinishes(objects){
  const names=['oak_wood_planks','white_plaster_02','white_oak_veneer'];
  if(objects.some(o=>o.kind==='Window'))names.push('sunny_vondelpark','rough_linen','Marble001');
  let timeout;
  await Promise.race([Promise.all(names.map(loadSample)),new Promise(resolve=>{timeout=setTimeout(resolve,1500);})]);
  clearTimeout(timeout);
}

// Upload small maps for the cutaway. Promote the same texture in place so
// scale, wrapping, UV coordinates and the direction of the grain stay fixed.
export function detailLevels(maps,redraw,signal){
  const pairs=maps.filter(m=>m?.userData.refine).map(map=>({map,small:map.image}));
  let timer,target=false,large=false;
  function set(high){
    clearTimeout(timer);
    target=high;
    if(high===large||signal.aborted)return;
    for(const {map,small} of pairs){
      const image=high?map.userData.refine():small;
      map.dispose();
      map.image=image;map.needsUpdate=true;
    }
    large=high;
  }
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  return {
    full:()=>set(true),
    view(near){
      if(!pairs.length||target===near||signal.aborted)return;
      clearTimeout(timer);target=near;
      if(large!==near)timer=setTimeout(()=>{if(!signal.aborted){set(near);redraw();}},near?180:3000);
    }
  };
}
