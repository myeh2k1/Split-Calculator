import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,type Store} from './calc.ts';
import {autosaveDraft,startReceipt,resumeReceipt,deleteReceipt} from './receiptHistory.ts';
const make=():Store=>({friends:[],groups:[],history:[],draft:fresh()});
test('blank editors do not create phantom receipts',()=>{
 const state=autosaveDraft(make());assert.equal(state.history.length,0);assert.equal(startReceipt(state).history.length,0);
});
test('first edit creates draft and subsequent edits update same ID',()=>{
 let s=make();const original=s.draft.id;
 s=autosaveDraft(s,{...s.draft,restaurant:'Dinner'});
 assert.equal(s.history.length,1);assert.equal(s.history[0].id,original);
 s=autosaveDraft(s,{...s.draft,total:'83.30'});
 assert.equal(s.history.length,1);assert.equal(s.history[0].total,'83.30');
});
test('new receipt preserves unfinished draft, then creates independent history entry',()=>{
 let s=make();s=autosaveDraft(s,{...s.draft,restaurant:'First',subtotal:'40'});
 const oldId=s.draft.id;s=startReceipt(s);assert.notEqual(s.draft.id,oldId);assert.equal(s.history.length,1);
 s=autosaveDraft(s,{...s.draft,restaurant:'Second',total:'50'});
 assert.equal(s.history.length,2);assert.equal(s.history.find(h=>h.id===oldId)?.subtotal,'40');
 s=resumeReceipt(s,oldId);assert.equal(s.draft.restaurant,'First');
 s=autosaveDraft(s,{...s.draft,subtotal:'45'});assert.equal(s.history.length,2);
 assert.equal(s.history.find(h=>h.id===oldId)?.subtotal,'45');
});
test('deleting current receipt cannot recreate it from stale draft',()=>{
 let s=make();s=autosaveDraft(s,{...s.draft,restaurant:'Delete'});
 const oldId=s.draft.id;s=deleteReceipt(s,oldId);assert.equal(s.history.length,0);
 assert.notEqual(s.draft.id,oldId);assert.equal(autosaveDraft(s).history.length,0);
});
import {setPaymentStatus,renameFriend} from './receiptHistory.ts';
function balancedState(){
 let s=make();const people=[{id:'a',name:'One'},{id:'b',name:'Two'},{id:'c',name:'Three'}];
 s={...s,friends:people};
 return autosaveDraft(s,{...s.draft,restaurant:'Dinner',subtotal:'30',total:'36',people,items:[
  {id:'i1',name:'Dish one',price:'10',owners:['a']},
  {id:'i2',name:'Dish two',price:'10',owners:['b']},
  {id:'i3',name:'Dish three',price:'10',owners:['c']},
 ],paidBy:'a'});
}
test('settlement flag toggles in history and active draft without editing receipt amounts',()=>{
 let s=balancedState(),id=s.draft.id;
 s=setPaymentStatus(s,id,'b',true);assert.deepEqual(s.history[0].settled,['b']);assert.deepEqual(s.draft.settled,['b']);
 assert.equal(s.draft.total,'36');
 s=setPaymentStatus(s,id,'a',true);assert.deepEqual(s.draft.settled,['b']);
 s=setPaymentStatus(s,id,'b',false);assert.deepEqual(s.draft.settled,[]);
});
test('history settlement does not change a different active draft',()=>{
 let s=balancedState(),id=s.draft.id;s=startReceipt(s);const active=s.draft.id;
 s=setPaymentStatus(s,id,'c',true);assert.equal(s.draft.id,active);assert.deepEqual(s.history.find(h=>h.id===id)?.settled,['c']);
 s=resumeReceipt(s,id);assert.deepEqual(s.draft.settled,['c']);
});
test('changing payment recipient or amount invalidates settlement flags',()=>{
 let s=balancedState(),id=s.draft.id;s=setPaymentStatus(s,id,'b',true);
 s=autosaveDraft(s,{...s.draft,restaurant:'Name only'});assert.deepEqual(s.draft.settled,['b']);
 s=autosaveDraft(s,{...s.draft,total:'39'});assert.deepEqual(s.draft.settled,[]);
 s=setPaymentStatus(s,id,'b',true);s=autosaveDraft(s,{...s.draft,paidBy:'c'});assert.deepEqual(s.draft.settled,[]);
});
test('renaming a friend preserves ID and group membership and historical snapshots',()=>{
 let s=balancedState(),old=s.draft.id;s={...s,groups:[{id:'g',name:'Crew',members:['b']}]};
 s=startReceipt(s);s=autosaveDraft(s,{...s.draft,people:[s.friends[1]]});
 s=renameFriend(s,'b','Renamed');assert.equal(s.friends.find(p=>p.id==='b')?.name,'Renamed');
 assert.equal(s.draft.people[0].name,'Renamed');assert.deepEqual(s.groups[0].members,['b']);
 assert.equal(s.history.find(h=>h.id===old)?.people.find(p=>p.id==='b')?.name,'Two');
 assert.equal(renameFriend(s,'b','One'),s);
});
