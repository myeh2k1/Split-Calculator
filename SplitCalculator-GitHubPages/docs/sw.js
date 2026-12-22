// Generated for any GitHub Pages repository path.
const SCOPE = self.registration.scope;
const PREFIX = 'split-calculator:' + SCOPE + ':';
const CACHE = PREFIX + '06410b70dbe07f74';
const FILES = ["./","assets/index-BG6vW9I3.js","assets/index-DCbhycaL.css","icon-192.png","icon-512.png","index.html","manifest.webmanifest"].map(f=>new URL(f,SCOPE).href);
const HOME = new URL('index.html',SCOPE).href;
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(SCOPE))return;
  if(req.mode==='navigate'){
    // Use the current complete cached build, instead of mixing newly deployed HTML with old assets.
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(HOME)).then(cached=>cached||fetch(req)));
  }else if(FILES.includes(req.url)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(cached=>cached||fetch(req)));
  }
});
