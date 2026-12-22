import {id,type ReceiptAttachment,type Receipt,type Store} from './calc.ts';
import {autosaveDraft} from './receiptHistory.ts';
export const MAX_PHOTO_SIZE=25*1024*1024;
const MIME=new Set(['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif','image/avif','image/bmp','image/tiff']);
export function validAttachments(value:unknown):value is ReceiptAttachment[]|undefined{
 if(value===undefined)return true;if(!Array.isArray(value))return false;
 const seen=new Set<string>();
 for(const m of value){if(!m||typeof m.id!=='string'||!m.id||seen.has(m.id)||typeof m.name!=='string'||!m.name.trim()||!MIME.has(m.mime)||!Number.isSafeInteger(m.size)||m.size<=0||m.size>MAX_PHOTO_SIZE||typeof m.addedAt!=='string')return false;seen.add(m.id);}
 return true;
}
export function photoMetadata(file:File):ReceiptAttachment{
 const ext=file.name.toLowerCase().split('.').pop()??'',mime=(file.type.toLowerCase()==='application/octet-stream'?'':file.type.toLowerCase())||({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',tif:'image/tiff',tiff:'image/tiff'} as Record<string,string>)[ext];
 if(!MIME.has(mime))throw Error('Choose a supported receipt image (JPEG, PNG, HEIC, WebP, etc.).');
 if(file.size<=0||file.size>MAX_PHOTO_SIZE)throw Error('Receipt photos must be between 1 byte and 25 MB.');
 return {id:id(),name:file.name||'receipt-photo',mime,size:file.size,addedAt:new Date().toISOString()};
}
export function receiptById(s:Store,rid:string){return s.draft.id===rid?s.draft:s.history.find(r=>r.id===rid);}
export function updateAttachments(s:Store,rid:string,attachments:ReceiptAttachment[]):Store{
 const r=receiptById(s,rid);if(!r)return s;
 const updated={...r,attachments};
 if(s.draft.id===rid)return autosaveDraft(s,updated);
 return {...s,history:s.history.map(h=>h.id===rid?updated:h)};
}
export function allAttachmentMetadata(s:Store):ReceiptAttachment[]{
 const map=new Map<string,ReceiptAttachment>();for(const r of [...s.history,s.draft])for(const m of r.attachments??[])map.set(m.id,m);return [...map.values()];
}
export function replaceAttachmentIds(s:Store,mapping:Map<string,string>):Store{
 const convert=(r:Receipt)=>({...r,attachments:r.attachments?.map(m=>({...m,id:mapping.get(m.id)??m.id}))});
 return {...s,draft:convert(s.draft),history:s.history.map(convert)};
}
export function withoutAttachments(s:Store):Store{
 const strip=(r:Receipt)=>({...r,attachments:[]});return {...s,draft:strip(s.draft),history:s.history.map(strip)};
}
type PhotoRecord={id:string;blob:Blob};
export class PhotoStore{
 private db:Promise<IDBDatabase>|undefined;
 private name:string;
 constructor(name:string){this.name=name;}
 private open(){
  if(this.db)return this.db;
  this.db=new Promise<IDBDatabase>((resolve,reject)=>{
   if(!globalThis.indexedDB){reject(Error('Local photo storage is unavailable'));return;}
   const req=indexedDB.open(this.name,1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('photos'))req.result.createObjectStore('photos',{keyPath:'id'});};
   req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();this.db=undefined;};resolve(db);};
   req.onerror=()=>reject(req.error??Error('Photo storage could not open'));req.onblocked=()=>reject(Error('Close other calculator windows and try again.'));
  }).catch(e=>{this.db=undefined;throw e;});
  return this.db;
 }
 private async write(action:(store:IDBObjectStore)=>void){
  const db=await this.open();
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('photos','readwrite');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Photo storage write failed'));tx.onerror=()=>reject(tx.error??Error('Photo storage write failed'));
   try{action(tx.objectStore('photos'));}catch(e){try{tx.abort();}catch{}reject(e);}
  });
 }
 async putMany(records:PhotoRecord[]){if(records.length)await this.write(s=>{for(const photo of records)s.put(photo);});}
 async get(id:string):Promise<Blob|null>{
  const db=await this.open();return new Promise((resolve,reject)=>{
   const req=db.transaction('photos','readonly').objectStore('photos').get(id);
   req.onsuccess=()=>resolve(req.result?.blob instanceof Blob?req.result.blob:null);req.onerror=()=>reject(req.error??Error('Photo could not be read'));
  });
 }
 async remove(ids:string[]){if(ids.length)await this.write(s=>{for(const id of ids)s.delete(id);});}
 async clear(){await this.write(s=>s.clear());}
 async close(){if(this.db){try{(await this.db).close();}finally{this.db=undefined;}}}
}
const base64=(bytes:Uint8Array)=>{let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);};
/** The previous flat JSON format remains readable. Attachment bytes are
 * included only in the exported file, not in localStorage. */
export async function createPhotoBackup(s:Store,db:PhotoStore):Promise<Blob>{
 const parts:BlobPart[]=['{"version":2,"store":',JSON.stringify(s),',"photos":['];let first=true;
 for(const m of allAttachmentMetadata(s)){
  const blob=await db.get(m.id);if(!blob||blob.size!==m.size)throw Error('A receipt photo is missing from local storage. Remove the missing attachment or export without photos.');
  if(!first)parts.push(',');first=false;
  parts.push(JSON.stringify({id:m.id,data:base64(new Uint8Array(await blob.arrayBuffer()))}));
 }
 parts.push(']}');return new Blob(parts,{type:'application/json'});
}
export function parsePhotoBackup(value:unknown,validate:(s:unknown)=>s is Store):{store:Store;records:PhotoRecord[]}{
 if(!value||typeof value!=='object')throw Error('Invalid backup file');
 const v=value as {version?:number;store?:unknown;photos?:unknown};
 const wrapped=v.version===2&&'store' in v,store=wrapped?v.store:value;
 if(!validate(store))throw Error('Invalid backup file');
 const metadata=allAttachmentMetadata(store),records:PhotoRecord[]=[],mapping=new Map<string,string>();
 if(metadata.length){
  if(!wrapped||!Array.isArray(v.photos))throw Error('Backup is missing receipt photo files.');
  const files=new Map<string,string>();
  for(const p of v.photos){if(!p||typeof p.id!=='string'||typeof p.data!=='string'||files.has(p.id))throw Error('Invalid receipt photo backup');files.set(p.id,p.data);}
  for(const m of metadata){
   const encoded=files.get(m.id);if(!encoded||encoded.length>Math.ceil(m.size/3)*4)throw Error('Missing or invalid receipt photo');
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));if(bytes.length!==m.size)throw Error('Receipt photo size does not match backup');
   const key=id();mapping.set(m.id,key);records.push({id:key,blob:new Blob([bytes],{type:m.mime})});
  }
 }
 return {store:replaceAttachmentIds(store,mapping),records};
}
