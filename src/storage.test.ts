import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readSavedStore,writeSavedStore,storageKey} from './storage.ts';
import {fresh,type Store} from './calc.ts';
const validate=(v:unknown):v is Store=>!!v&&typeof v==='object'&&'draft' in v&&'history' in v;
const path='/Split-Calculator/';
const mock=()=>{const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)},data};};
const make=(name:string):Store=>{const draft={...fresh(),restaurant:name};return {draft,history:[draft],friends:[],groups:[]};};
test('release-independent key retains data and merges original storage once',()=>{
 const store=mock(),older=make('Old cafe'),newer=make('New cafe');
 store.setItem('split-calculator-v1',JSON.stringify(older));store.setItem(storageKey(path),JSON.stringify(newer));
 const merged=readSavedStore(store,path,validate)!;
 assert.equal(merged.history.length,2);assert.equal(merged.draft.restaurant,'New cafe');
 writeSavedStore(store,path,merged,validate);
 assert.deepEqual(readSavedStore(store,path,validate),merged);
 const deleted={...merged,history:[]};writeSavedStore(store,path,deleted,validate);
 assert.deepEqual(readSavedStore(store,path,validate),deleted);
});
test('recovers locally stored backup if primary copy disappears',()=>{
 const store=mock(),state=make('Sage cafe');writeSavedStore(store,path,state,validate);
 store.data.delete(storageKey(path));assert.deepEqual(readSavedStore(store,path,validate),state);
});
test('refuses to overwrite corrupt existing data when no valid recovery exists',()=>{
 const store=mock();store.setItem(storageKey(path),'invalid');
 assert.throws(()=>readSavedStore(store,path,validate));assert.throws(()=>writeSavedStore(store,path,make('new'),validate));
 assert.equal(store.getItem(storageKey(path)),'invalid');
});
