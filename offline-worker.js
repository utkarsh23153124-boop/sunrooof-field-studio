// Bump the revision whenever the standalone shell changes.
const prefix='field-studio-shell:'+self.registration.scope+':';
const cacheName=prefix+(self.fieldPlanner?.revision||'survey-172');
const assets=['index.html','field-flow.js','object-measurements.js','sync-health.js','measurements.js','measurement-inputs.js','room-management.js','kitchen.js','plane-points.js','kitchen-ui.js','kitchen.css','field-flow.css','studio.css','site-media.css','site-media.js','media-store.js','guidance.css','guidance.js','measurement-lessons.js','field-language.js','style.css','laptop.css','cloud-store.js','cloud.js','vendor/supabase/supabase-2.121.0.js','vendor/supabase/LICENSE','app.js','object-commands.js','footprints.js','room-shapes.js','room-preview.js','room-scene.js','room-photo.js','room-tour.js','room-samples.js','room-finishes.js','finishes/Marble001.webp','finishes/interior_tiles.webp','finishes/oak_wood_planks.webp','finishes/rough_linen.webp','finishes/sunny_vondelpark.webp','finishes/white_oak_veneer.webp','finishes/white_plaster_02.webp','room-panels.js','room-planters.js','room-inspect.js','room-controls.js','daylight.js','daylight.css','room-walk.js','room-navigation.js','room-map.js','room-joints.js','room-studio.css','workspace.css','workspace-security.js','vendor/three/three.js','vendor/three/LICENSE','spoken-run.js','openings.js','quotation.js','quote-rooms.js','quotation/client-name.js','quotation/commercial.js','quotation/country-pricing.js','quotation/revision.js','quotation/quotation-document.js','plan-view.js','survey-storage.js','edit-history.js','model.js','cad.js','placement.js','placement-worker.js','product-view.js','post-pdf.js','marked-areas.js','measure-tools.js','plan-measure.js','curves.js','guides.js','handoff.js','dxf-template.js','manifest.webmanifest','field-180.png','field-192.png','field-512.png','brand/gallery/GR-cover.webp','brand/gallery/MI-BZ-1.jpg','brand/gallery/CL-TK-2.jpg','brand/Original-Light.woff2','brand/DM-Sans-Regular.woff2']
  .map(path=>new URL(path,self.registration.scope).href);
const index=assets[0];
const clips=new Set((self.fieldPlanner?.clips||[]).map(path=>new URL(path,self.registration.scope).href));
// The public survey package has no planner. The private local server supplies
// the allowlist, including imports used by the separate placement worker.
for(const path of self.fieldPlanner?.assets||[]){
  assets.push(new URL(path,self.location.origin).href);
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    // Missing decorative samples must not prevent a field survey going offline.
    const finish=url=>url.endsWith('.webp');
    await cache.addAll(assets.filter(url=>!finish(url)).map(url=>new Request(url,{cache:'reload'})));
    await Promise.allSettled(assets.filter(finish).map(url=>cache.add(new Request(url,{cache:'reload'}))));
    // The room is usable before optional voice downloads finish.
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
let guideJob,retryGuides=false;
async function fillGuides(){
  const cache=await caches.open(cacheName);
  const saved=new Set((await cache.keys()).map(r=>r.url));
  const language=url=>url.endsWith('-hi.m4a')?'hi':'en';
  const progress={type:'guide-progress',hi:{done:0,total:0},en:{done:0,total:0}};
  const pending=[];
  for(const url of clips){
    const lang=progress[language(url)];
    lang.total++;
    if(saved.has(url))lang.done++;else pending.push(url);
  }
  const report=async()=>{
    for(const page of await self.clients.matchAll({type:'window'}))page.postMessage(progress);
  };
  await report();
  // A failed clip stays missing and is retried on reconnect or help open.
  for(let i=0;i<pending.length&&self.navigator.onLine!==false;i+=6){
    await Promise.allSettled(pending.slice(i,i+6).map(async url=>{
      await cache.add(new Request(url,{cache:'reload',signal:AbortSignal.timeout(12000)}));
      progress[language(url)].done++;
    }));
    await report();
    if(retryGuides)break;
  }
}
self.addEventListener('message',event=>{
  if(event.data?.type!=='cache-guides'||!clips.size)return;
  if(guideJob)retryGuides=true;
  else guideJob=(async()=>{
    do{retryGuides=false;await fillGuides();}while(retryGuides&&self.navigator.onLine!==false);
  })().finally(()=>{guideJob=null;});
  event.waitUntil(guideJob);
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const path=url.origin+url.pathname;
  const entry=event.request.mode==='navigate'&&(path===self.registration.scope||path===index);
  if(!entry&&!clips.has(event.request.url)&&!assets.includes(event.request.url))return;
  event.respondWith((async()=>{
    const key=entry?index:event.request.url;
    // Mobile audio players request byte ranges even for a short offline clip.
    if(clips.has(key)){
      const recording=await caches.open(cacheName).then(c=>c.match(key)).catch(()=>null);
      if(!recording)return fetch(event.request);
      const range=/^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('Range')||'');
      if(!range)return recording;
      const data=await recording.arrayBuffer(),size=data.byteLength;
      const from=Number(range[1]),to=range[2]?Math.min(size-1,Number(range[2])):size-1;
      if(from>to)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
      return new Response(data.slice(from,to+1),{status:206,headers:{
        'Content-Type':'audio/mp4','Accept-Ranges':'bytes','Content-Length':String(to-from+1),
        'Content-Range':'bytes '+from+'-'+to+'/'+size
      }});
    }
    // Local files change while the app is installed. Prefer the running
    // server, and keep the installed shell available when it is offline.
    if(self.navigator.onLine!==false&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)){
      try{
        const response=await fetch(event.request,{cache:'no-store'});
        if(response.ok)return response;
      }catch{/* The field app still opens without the local server. */}
    }
    try{
      const cached=await (await caches.open(cacheName)).match(key);
      if(cached)return cached;
    }catch{/* Browser storage may be temporarily unavailable. */}
    return fetch(event.request);
  })());
});
