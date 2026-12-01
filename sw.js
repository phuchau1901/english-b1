// English B1 - Dec 1 update 9. Network-first for pages; no lost answers.
const CACHE = 'english-b1-iphone-v12-remove-signs-intro';
const CORE = ['./index.html'];
const AUDIO = ['./listening-text2.mp3', './listening-text18.mp3'];
const OPTIONAL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    // Do not let a missing optional icon block installation.
    await Promise.allSettled(OPTIONAL.map(asset => c.add(asset)));
    // Download audio separately. Do not delay HTML app installation on two large media files.
    // Offline listening becomes available as soon as both files are cached.
    await Promise.allSettled(AUDIO.map(async asset => {
      const request = new Request(new URL(asset, self.registration.scope).href);
      const existing = await caches.match(request);
      if (existing && existing.ok) await c.put(request, existing.clone());
      else await c.add(request);
    }));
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

  if (url.pathname.endsWith('.mp3') && event.request.headers.has('range')) {
    event.respondWith((async () => {
      const range = event.request.headers.get('range') || '';
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) return fetch(event.request);
      const fullRequest = new Request(url.href, {method:'GET'});
      let cached = await caches.match(fullRequest);
      if (!cached) {
        const response = await fetch(fullRequest);
        if (!response.ok) return response;
        cached = response.clone();
        const cache = await caches.open(CACHE);
        cache.put(fullRequest,response).catch(()=>{});
      }
      const bytes = await cached.blob();
      const size = bytes.size;
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : size - 1;
      if (!match[1] && match[2]) start = Math.max(0,size-Number(match[2]));
      if (start >= size || end < start) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
      end = Math.min(end,size-1);
      const part = bytes.slice(start,end+1,'audio/mpeg');
      return new Response(part,{status:206,headers:{
        'Content-Type':'audio/mpeg', 'Content-Range':`bytes ${start}-${end}/${size}`,
        'Accept-Ranges':'bytes', 'Content-Length':String(part.size)
      }});
    })().catch(()=>Response.error()));
    return;
  }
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
