// Bump the revision whenever the standalone shell changes.
const prefix='field-studio-shell:'+self.registration.scope+':';
const cacheName=prefix+(self.fieldPlanner?.revision||'2026-12-21.field103');
const assets=['index.html','style.css','cloud-store.js','cloud.js','vendor/supabase/supabase-2.117.2.js','vendor/supabase/LICENSE','app.js','openings.js','brand/proposal.png','quotation.js','quote-rooms.js','quotation/client-name.js','quotation/commercial.js','quotation/country-pricing.js','quotation/revision.js','quotation/quotation-document.js','plan-view.js','survey-storage.js','model.js','cad.js','placement.js','placement-worker.js','product-view.js','post-pdf.js','marked-areas.js','curves.js','guides.js','handoff.js','dxf-template.js','manifest.webmanifest','field-180.png','field-192.png','field-512.png','brand/wordmark.png','brand/Original-Light.woff2','brand/DM-Sans-Regular.woff2']
  .map(path=>new URL(path,self.registration.scope).href);
const index=assets[0];
// The public survey package has no planner. The private local server supplies
// the allowlist, including imports used by the separate placement worker.
for(const path of self.fieldPlanner?.assets||[]){
  assets.push(new URL(path,self.location.origin).href);
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));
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
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const path=url.origin+url.pathname;
  const entry=event.request.mode==='navigate'&&(path===self.registration.scope||path===index);
  if(!entry&&!assets.includes(event.request.url))return;
  event.respondWith((async()=>{
    const key=entry?index:event.request.url;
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
