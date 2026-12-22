import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const folder='docs';
const list=(dir,prefix='')=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(join(dir,e.name),prefix+e.name+'/'):[prefix+e.name]);
const assets=list(folder).filter(f=>f!=='sw.js'&&f!=='.nojekyll').sort();
const hash=createHash('sha256');
for(const f of assets){hash.update(f);hash.update(readFileSync(join(folder,f)));}
const version=hash.digest('hex').slice(0,16);
writeFileSync(join(folder,'sw.js'),`// Generated for any GitHub Pages repository path.
const SCOPE = self.registration.scope;
const PREFIX = 'split-calculator:' + SCOPE + ':';
const CACHE = PREFIX + '${version}';
const FILES = ${JSON.stringify(['./',...assets])}.map(f=>new URL(f,SCOPE).href);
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
`);
writeFileSync(join(folder,'.nojekyll'),'');
console.log('Offline cache generated:',assets.length,'assets',version);
