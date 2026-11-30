// English B1 - Nov 30 update 4. Network-first for pages; no lost answers.
const CACHE = 'english-b1-iphone-v5-mobile-sections';
const CORE = ['./index.html'];
const OPTIONAL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    // Do not let a missing optional icon block installation.
    await Promise.allSettled(OPTIONAL.map(asset => c.add(asset)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('english-b1-iphone-') && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if(event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if(url.origin !== self.location.origin) return;
  if(event.request.mode === 'navigate') {
    event.respondWith((async()=>{
      try {
        const response = await fetch(event.request, {cache:'no-store'});
        if(response.ok) {
          const cache = await caches.open(CACHE);
          cache.put('./index.html',response.clone()).catch(()=>{});
          return response;
        }
        throw Error('Network response not OK');
      } catch(e) {
        return await caches.match('./index.html') || Response.error();
      }
    })());
  } else {
    event.respondWith((async()=>{
      const cached=await caches.match(event.request);
      if(cached)return cached;
      try {
        const response=await fetch(event.request);
        if(response.ok) {
          const cache=await caches.open(CACHE);
          cache.put(event.request,response.clone()).catch(()=>{});
        }
        return response;
      } catch(e) { return Response.error(); }
    })());
  }
});
