import {test} from 'node:test';
import assert from 'node:assert/strict';
import {friendSections,moveFriend,setOccasional,pickerFriends} from './friendPreferences.ts';
import {fresh,type Store} from './calc.ts';
import {getBalances} from './balances.ts';
import {readSavedStore,writeSavedStore} from './storage.ts';
const me={id:'me',name:'Me'},a={id:'a',name:'Alex'},b={id:'b',name:'Bailey'},c={id:'c',name:'Casey'},d={id:'d',name:'Dana'};
const make=():Store=>({friends:[me,a,b,c,d],groups:[{id:'crew',name:'Crew',members:['a','c']}],history:[],draft:{...fresh(),people:[me,a],restaurant:'Dinner'},ledger:[{id:'one',friendId:'c',friendName:'Casey',kind:'covered-for-friend',amount:500,date:'2026-12-22',description:'Boba'}]});
const names=(list:{id:string}[])=>list.map(p=>p.id);
test('legacy stores default all friends to frequent in existing order',()=>{
 const s=make();assert.deepEqual(names(friendSections(s).regular),['me','a','b','c','d']);assert.deepEqual(friendSections(s).occasional,[]);
});
test('move arrows reorder only within the frequency section',()=>{
 const s=setOccasional(setOccasional(make(),'b',true),'d',true);
 const n=moveFriend(s,'c',-1);assert.deepEqual(names(friendSections(n).regular),['me','c','a']);assert.deepEqual(names(friendSections(n).occasional),['b','d']);
 const m=moveFriend(n,'d',-1);assert.deepEqual(names(friendSections(m).occasional),['d','b']);
 assert.equal(moveFriend(m,'d',-1),m);assert.equal(moveFriend(m,'missing',1),m);
});
test('hiding a friend does not change receipt, group membership, or balance',()=>{
 const s=make(),next=setOccasional(s,'c',true);
 assert.equal(next.history,s.history);assert.equal(next.draft,s.draft);assert.equal(next.groups,s.groups);assert.equal(next.ledger,s.ledger);
 assert.deepEqual(getBalances(next),getBalances(s));
 assert.deepEqual(names(friendSections(next).occasional),['c']);assert.equal(setOccasional(next,'me',true),next);
});
test('restoring occasional friend appends to frequent section without altering other order',()=>{
 const s=setOccasional(make(),'a',true);
 assert.deepEqual(names(friendSections(setOccasional(s,'a',false)).regular),['me','b','c','d','a']);
});
test('receipt picker excludes selected friends and searches both sections',()=>{
 const s=setOccasional(make(),'c',true);
 const base=pickerFriends(s,[me,a]);assert.deepEqual(names(base.regular),['b','d']);assert.deepEqual(names(base.occasional),['c']);
 const found=pickerFriends(s,[me,a],'case');assert.deepEqual(found.regular,[]);assert.deepEqual(names(found.occasional),['c']);
 assert.deepEqual(pickerFriends(s,[me,c],'case').occasional,[]);
});
test('preferences persist across release-independent storage roundtrip',()=>{
 const data=new Map<string,string>(),storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}};
 const valid=(x:unknown):x is Store=>!!x&&typeof x==='object'&&'friends' in x;
 const input=moveFriend(setOccasional(make(),'c',true),'b',-1);
 writeSavedStore(storage,'/Split-Calculator/',input,valid);
 const loaded=readSavedStore(storage,'/Split-Calculator/',valid)!;
 assert.deepEqual(friendSections(loaded),friendSections(input));
 assert.deepEqual(loaded.ledger,input.ledger);
});
