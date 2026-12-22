import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
const scope='https://example.github.io/my-receipt-tool/';
const html=readFileSync('docs/index.html','utf8');
const links=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]);
for(const ref of links){assert(ref.startsWith('./'), 'Nonrelative path: '+ref);assert(existsSync('docs/'+ref.slice(2)),'Missing '+ref);}
const manifest=JSON.parse(readFileSync('docs/manifest.webmanifest','utf8'));
for(const key of ['start_url','scope','id'])assert.equal(new URL(manifest[key],scope).href,scope);
for(const icon of manifest.icons){const url=new URL(icon.src,scope);assert(url.href.startsWith(scope));assert(existsSync('docs/'+url.href.slice(scope.length)));}
const handlers=new Map,stored=new Map;
const otherCache='split-calculator:https://example.github.io/other-project/:old';
stored.set(otherCache,new Map());
const previousCache='split-calculator:'+scope+':old';
stored.set(previousCache,new Map());
const urlOf=r=>typeof r==='string'?r:r.url;
const caches={
 open:async key=>{if(!stored.has(key))stored.set(key,new Map());const cache=stored.get(key);return {
 addAll:async requests=>{for(const r of requests){const path=new URL(r.url).pathname.slice(new URL(scope).pathname.length)||'index.html';assert(existsSync('docs/'+path),'Precache file missing: '+path);cache.set(r.url,readFileSync('docs/'+path));}},
 match:async r=>cache.get(urlOf(r))
 }},
 keys:async()=>[...stored.keys()],
 delete:async key=>stored.delete(key)
};
const self={registration:{scope},addEventListener:(k,cb)=>handlers.set(k,cb),skipWaiting:()=>Promise.resolve(),clients:{claim:()=>Promise.resolve()}};
vm.runInNewContext(readFileSync('docs/sw.js','utf8'),{self,caches,URL,Request,fetch:()=>Promise.reject(new Error('offline'))});
const waitEvent=async type=>{let p;handlers.get(type)({waitUntil:x=>p=x});await p;};
await waitEvent('install');await waitEvent('activate');
assert(stored.has(otherCache));assert(!stored.has(previousCache));
let p;
handlers.get('fetch')({request:{url:scope,method:'GET',mode:'navigate'},respondWith:v=>p=v});
assert.equal((await p).toString(),html,'offline HTML not served');
const script=links.find(ref=>ref.endsWith('.js'));
handlers.get('fetch')({request:{url:new URL(script,scope).href,method:'GET'},respondWith:v=>p=v});
assert((await p).length>0);
for(const name of ['tesseract.min.js','worker.min.js','tesseract-core-lstm.js','tesseract-core-lstm.wasm','eng.traineddata.gz','opencv.js']){
 const url=new URL('ocr/'+name,scope).href;
 handlers.get('fetch')({request:{url,method:'GET'},respondWith:v=>p=v});
 assert.deepEqual(await p,readFileSync('docs/ocr/'+name),'Offline OCR asset missing: '+name);
}
let handled=false;
handlers.get('fetch')({request:{url:'https://example.github.io/other-project/index.html',method:'GET',mode:'navigate'},respondWith:()=>handled=true});
assert.equal(handled,false);
console.log('Verified relative URLs, manifest scope, offline cached HTML + JS + OCR assets, and per-repository cache isolation.');
