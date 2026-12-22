import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,calculate,type Store} from './calc.ts';
import {autosaveDraft,startReceipt,resumeReceipt} from './receiptHistory.ts';
import {getBalances,recordReceiptPayment,receiptPayments} from './balances.ts';
import {PhotoStore,photoMetadata,updateAttachments,allAttachmentMetadata,createPhotoBackup,parsePhotoBackup,validAttachments,withoutAttachments} from './receiptAttachments.ts';
const me={id:'me',name:'Me'},friend={id:'friend',name:'Friend'};
const make=():Store=>({friends:[me,friend],groups:[],history:[],draft:fresh(),ledger:[]});
const bytes=new Uint8Array([255,216,255,224,4,0,17,128,255,217]);
const image=()=>new File([bytes],'receipt.jpg',{type:'image/jpeg'});
const dbName=()=>crypto.randomUUID();
const valid=(x:unknown):x is Store=>!!(x&&typeof x==='object'&&'draft' in x&&'history' in x&&Array.isArray(x.history)&&validAttachments((x.draft as Store['draft']).attachments)&&x.history.every(r=>validAttachments(r.attachments)));
test('receipt photo bytes persist after closing and reopening IndexedDB',async()=>{
 const file=image(),meta=photoMetadata(file),name=dbName(),db=new PhotoStore(name);
 await db.putMany([{id:meta.id,blob:file}]);await db.close();
 const reopened=new PhotoStore(name),saved=await reopened.get(meta.id);
 assert.ok(saved);assert.equal(saved.type,'image/jpeg');assert.deepEqual(new Uint8Array(await saved.arrayBuffer()),bytes);
 await reopened.remove([meta.id]);assert.equal(await reopened.get(meta.id),null);await reopened.close();
});
test('manual attachment does not change calculations, payments, or balances',()=>{
 let s=make();s=autosaveDraft(s,{...s.draft,restaurant:'Dinner',subtotal:'30',total:'36',paidBy:'me',people:[me,friend],items:[{id:'dish',name:'Shared',price:'30',owners:['me','friend']}]});
 s=recordReceiptPayment(s,s.draft,'friend');
 const calc=calculate(s.draft),balances=getBalances(s),status=receiptPayments(s,s.draft),m=photoMetadata(image());
 const next=updateAttachments(s,s.draft.id,[m]);assert.deepEqual(calculate(next.draft),calc);assert.deepEqual(getBalances(next),balances);assert.deepEqual(receiptPayments(next,next.draft),status);assert.equal(next.ledger,s.ledger);assert.equal(next.history.length,1);assert.deepEqual(next.history[0].attachments,[m]);
 const removed=updateAttachments(next,next.draft.id,[]);assert.deepEqual(getBalances(removed),balances);assert.deepEqual(calculate(removed.draft),calc);assert.equal(removed.ledger,s.ledger);
});
test('photo-only drafts autosave and photos remain attached across new receipt and resume',()=>{
 let s=make();const old=s.draft.id,m=photoMetadata(image());s=updateAttachments(s,old,[m]);assert.equal(s.history.length,1);
 s=startReceipt(s);assert.equal(s.draft.attachments,undefined);assert.deepEqual(s.history[0].attachments,[m]);
 s=resumeReceipt(s,old);assert.deepEqual(s.draft.attachments,[m]);assert.equal(allAttachmentMetadata(s).length,1);
});
test('backup roundtrip retains both photos exactly, and remaps IDs safely',async()=>{
 const db=new PhotoStore(dbName()),file=image(),m1=photoMetadata(file),m2=photoMetadata(file);
 let s=make();s=updateAttachments(s,s.draft.id,[m1,m2]);await db.putMany([{id:m1.id,blob:file},{id:m2.id,blob:file}]);
 const raw=JSON.parse(await (await createPhotoBackup(s,db)).text());assert.equal(raw.photos.length,2);
 const restored=parsePhotoBackup(raw,valid);assert.equal(restored.records.length,2);assert.equal(restored.store.draft.id,s.draft.id);assert.notEqual(restored.store.draft.attachments?.[0].id,m1.id);assert.deepEqual(restored.store.draft.attachments,restored.store.history[0].attachments);
 await db.putMany(restored.records);for(const m of allAttachmentMetadata(restored.store)){const blob=await db.get(m.id);assert.ok(blob);assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes);}
 assert.ok(await db.get(m1.id));await db.remove([m1.id,m2.id]);assert.ok(await db.get(restored.records[0].id));await db.clear();assert.equal(await db.get(restored.records[0].id),null);await db.close();
});
test('legacy backups restore and export without attachments remains valid',async()=>{
 const s=make(),restored=parsePhotoBackup(s,valid);assert.equal(restored.records.length,0);assert.equal(restored.store.draft.id,s.draft.id);
 const attached=updateAttachments(s,s.draft.id,[photoMetadata(image())]);const db=new PhotoStore(dbName());
 await assert.rejects(createPhotoBackup(attached,db),/missing/);
 const raw=JSON.parse(await (await createPhotoBackup(withoutAttachments(attached),db)).text());assert.deepEqual(raw.photos,[]);assert.equal(parsePhotoBackup(raw,valid).records.length,0);await db.close();
});
test('metadata and corrupted or missing photo backups are rejected',()=>{
 const m=photoMetadata(image()),s=updateAttachments(make(),make().draft.id,[]);const withPhoto=updateAttachments(s,s.draft.id,[m]);
 assert.ok(validAttachments([m]));assert.equal(validAttachments([m,m]),false);assert.equal(validAttachments([{...m,size:0}]),false);
 assert.throws(()=>photoMetadata(new File(['x'],'bad.svg',{type:'image/svg+xml'})));
 assert.throws(()=>parsePhotoBackup({version:2,store:withPhoto,photos:[{id:m.id,data:'YQ=='}]},valid),/size/);
 assert.throws(()=>parsePhotoBackup({version:2,store:withPhoto,photos:[]},valid),/Missing/);
});
