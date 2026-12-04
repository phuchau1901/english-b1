// English B1 PWA - fast start for iPhone; never touches saved quiz answers.
const APP_CACHE='english-b1-iphone-v27-word-inline-blank-boxes';
const AUDIO_CACHE='english-b1-audio-v1';
const HOME=new URL('./index.html',self.registration.scope).href;
const MEDIA=['listening-text2.mp3','listening-text18.mp3','listening-text7.mp3','listening-text10.mp3','listening-text54.mp3','listening-text55.mp3','listening-text33.mp3','listening-text34.mp3'];
const audioUrl=name=>new URL('./'+name,self.registration.scope).href;

// Install is quick: don't block activation by downloading both MP3 files.
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(APP_CACHE);
    await cache.add(new Request(HOME,{cache:'reload'}));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    // Keep any audio already available offline across application upgrades.
    const mediaCache=await caches.open(AUDIO_CACHE);
    for(const file of MEDIA){
      const url=audioUrl(file);
      if(!await mediaCache.match(url)){
        const existing=await caches.match(url);
        if(existing&&existing.ok&&existing.status===200){
          try{await mediaCache.put(url,existing.clone())}catch(e){}
        }
      }
    }
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith('english-b1-iphone-')&&name!==APP_CACHE)
      .map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();
});
async function backgroundUpdate(){
  try{
    const response=await fetch(new Request(HOME,{cache:'no-store'}));
    if(response.ok)(await caches.open(APP_CACHE)).put(HOME,response.clone()).catch(()=>{});
  }catch(e){}
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;

  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      const cached=await caches.match(HOME);
      if(cached){
        // Show the existing app immediately; refresh it in the background for next launch.
        event.waitUntil(backgroundUpdate());
        return cached;
      }
      const res=await fetch(req);
      if(res.ok)(await caches.open(APP_CACHE)).put(HOME,res.clone()).catch(()=>{});
      return res;
    })());
    return;
  }

  if(MEDIA.some(name=>url.pathname.endsWith('/'+name))){
    const plain=new Request(url.href,{method:'GET'});
    if(req.headers.has('range')){
      event.respondWith((async()=>{
        const cached=await caches.match(plain);
        if(!cached||cached.status!==200){
          // Let Safari stream the requested range at once.
          // Fetch a full copy in background for subsequent offline listening.
          event.waitUntil(fetch(plain).then(async res=>{
            if(res.ok&&res.status===200)(await caches.open(AUDIO_CACHE)).put(plain,res.clone());
          }).catch(()=>{}));
          return fetch(req);
        }
        const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'');
        if(!match)return fetch(req);
        const blob=await cached.blob();
        const size=blob.size;
        let first=match[1]?Number(match[1]):0;
        let last=match[2]?Number(match[2]):size-1;
        if(!match[1]&&match[2])first=Math.max(0,size-Number(match[2]));
        if(first>=size||last<first)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
        last=Math.min(last,size-1);
        const chunk=blob.slice(first,last+1,'audio/mpeg');
        return new Response(chunk,{status:206,headers:{'Content-Type':'audio/mpeg',
          'Content-Range':`bytes ${first}-${last}/${size}`,
          'Content-Length':String(chunk.size),'Accept-Ranges':'bytes'}});
      })());
    }else{
      event.respondWith((async()=>{
        const c=await caches.match(plain);
        if(c)return c;
        const res=await fetch(req);
        if(res.ok&&res.status===200)(await caches.open(AUDIO_CACHE)).put(plain,res.clone()).catch(()=>{});
        return res;
      })());
    }
    return;
  }
  // Icons, manifest, and sign data: cache on first request. Never delay first screen.
  event.respondWith((async()=>{
    const cached=await caches.match(req);
    if(cached)return cached;
    const response=await fetch(req);
    if(response.ok)(await caches.open(APP_CACHE)).put(req,response.clone()).catch(()=>{});
    return response;
  })());
});
