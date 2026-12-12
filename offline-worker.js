// Bump the revision whenever the standalone shell changes.
const prefix='field-studio-shell:'+self.registration.scope+':';
const cacheName=prefix+'2026-12-12.survey3';
const assets=['index.html','style.css','app.js','survey-storage.js','model.js','curves.js','guides.js','handoff.js','dxf-template.js']
  .map(path=>new URL(path,self.registration.scope).href);
const index=assets[0];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));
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
    const cache=await caches.open(cacheName);
    return (await cache.match(entry?index:event.request.url)) || fetch(event.request);
  })());
});
