import type {Store} from './calc.ts';
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
type Validator=(x:unknown)=>x is Store;
// This namespace is independent of releases, build hashes and service worker caches.
export const storageKey=(path:string)=>'split-calculator-v1:'+path.replace(/\/?$/,'/');
const legacyKey='split-calculator-v1';
function decode(raw:string|null,validate:Validator):Store|null{
 if(!raw)return null;
 try{const data=JSON.parse(raw);return validate(data)?data:null;}catch{return null;}
}
function merge(current:Store,legacy:Store):Store{
 const combine=<T extends {id:string}>(a:T[],b:T[])=>[...a,...b.filter(x=>!a.some(y=>y.id===x.id))];
 const active=!!(current.draft.restaurant||current.draft.subtotal||current.draft.total||current.draft.items.length||current.draft.people.length||current.draft.attachments?.length);
 const draft=active?current.draft:legacy.draft;
 const history=combine(current.history,legacy.history);
 if(active&&legacy.draft.id!==draft.id&&(legacy.draft.restaurant||legacy.draft.items.length||legacy.draft.subtotal||legacy.draft.total||legacy.draft.people.length||legacy.draft.attachments?.length)&&!history.some(h=>h.id===legacy.draft.id))history.push(legacy.draft);
 return {...current,draft,history,friends:combine(current.friends,legacy.friends),groups:combine(current.groups,legacy.groups),ledger:combine(current.ledger??[],legacy.ledger??[]),occasionalFriendIds:[...new Set([...(current.occasionalFriendIds??[]),...(legacy.occasionalFriendIds??[]).filter(id=>!current.friends.some(p=>p.id===id))])]};
}
export function readSavedStore(storage:StorageLike,path:string,validate:Validator):Store|null{
 const key=storageKey(path),raw=storage.getItem(key),backup=storage.getItem(key+':recovery');
 const primary=decode(raw,validate),recovery=decode(backup,validate);
 const current=primary??recovery;
 if((raw||backup)&&!current)throw Error('Stored data is unreadable; refusing to overwrite it.');
 // Old standalone/GitHub builds used a non-scoped key. Merge once; never
 // re-import deliberately deleted entries from it after the first migration.
 if(storage.getItem(key+':migrated')!=='1'){
  const legacy=decode(storage.getItem(legacyKey),validate);
  if(legacy)return current?merge(current,legacy):legacy;
 }
 return current;
}
export function writeSavedStore(storage:StorageLike,path:string,store:Store,validate:Validator):void{
 const key=storageKey(path),raw=storage.getItem(key),backup=storage.getItem(key+':recovery');
 if((raw||backup)&&!decode(raw,validate)&&!decode(backup,validate))throw Error('Stored data is unreadable; refusing to overwrite it.');
 const serialized=JSON.stringify(store);
 // Store the authoritative copy first. Recovery is a second copy of the
 // same state, so deliberate deletion never resurrects from an older snapshot.
 storage.setItem(key,serialized);
 storage.setItem(key+':recovery',serialized);
 storage.setItem(key+':migrated','1');
}
