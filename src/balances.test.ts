import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,type Receipt,type Store,type BalanceEntry} from './calc.ts';
import {getBalances,validLedger,saveBalanceEntry,removeBalanceEntry} from './balances.ts';
import {setPaymentStatus,autosaveDraft,renameFriend} from './receiptHistory.ts';
const me={id:'me',name:'Me'}, friend={id:'alex',name:'Alex'},other={id:'sam',name:'Sam'};
const receipt=(over:Partial<Receipt>={}):Receipt=>({...fresh(),restaurant:'Dinner',subtotal:'30.00',total:'36.00',paidBy:'me',people:[me,friend,other],items:[{id:'meal',name:'Meal',price:'30.00',owners:['me','alex','sam']}],...over});
const store=(history:Receipt[]=[],ledger:BalanceEntry[]=[]):Store=>({friends:[me,friend,other],groups:[],history,draft:fresh(),ledger});
const entry=(kind:BalanceEntry['kind'],amount:number,over:Partial<BalanceEntry>={}):BalanceEntry=>({id:crypto.randomUUID(),friendId:'alex',friendName:'Alex',kind,amount,date:'2026-12-22',description:'Boba or payment',...over});
const alex=(s:Store)=>getBalances(s).find(b=>b.person.id==='alex')!;
test('receipts calculate exact signed net balances in both directions and count active receipt once',()=>{
 const r=receipt(),s=store([r,receipt({paidBy:'alex'}),receipt({paidBy:'sam',settled:['me']})]);s.draft=r;
 assert.equal(alex(s).balance,0);assert.equal(alex(s).lines.length,2);assert.equal(getBalances(s).find(b=>b.person.id==='sam')?.balance,1200);
});
test('flat purchases and partial payments do not use receipt multiplier',()=>{
 let s=store([receipt()]);
 s=saveBalanceEntry(s,entry('covered-for-me',325));s=saveBalanceEntry(s,entry('covered-for-friend',199));s=saveBalanceEntry(s,entry('payment-received',500));
 assert.equal(alex(s).receiptTotal,1200);assert.equal(alex(s).manualTotal,-626);assert.equal(alex(s).balance,574);
 s=saveBalanceEntry(s,entry('payment-received',574));assert.equal(alex(s).balance,0);
 s=saveBalanceEntry(s,entry('covered-for-me',250));assert.equal(alex(s).balance,-250);s=saveBalanceEntry(s,entry('payment-sent',250));assert.equal(alex(s).balance,0);
});
test('individually paid flags exclude a direct receipt obligation without changing ledger',()=>{
 const r=receipt(),s=store([r],[entry('covered-for-me',199)]);
 const next=setPaymentStatus(s,r.id,'alex',true);assert.equal(alex(next).balance,-199);
 assert.equal(alex(setPaymentStatus(next,r.id,'alex',false)).balance,1001);
 const otherReceipt=receipt({paidBy:'alex'});assert.equal(alex(setPaymentStatus(store([otherReceipt]),otherReceipt.id,'me',true)).balance,0);
});
test('ignores unfinished receipts, missing payer and third-party-only receipts',()=>{
 const s=store([receipt({paidBy:''}),receipt({subtotal:'99.00'}),receipt({people:[friend,other],items:[{id:'x',name:'Meal',price:'30.00',owners:['alex','sam']}],paidBy:'alex'})]);assert.equal(alex(s).balance,0);
});
test('pay-on-behalf allocations affect the correct friend based on final receipt responsibility',()=>{
 assert.equal(alex(store([receipt({covers:{sam:'alex'}})])).balance,2400);
 assert.equal(alex(store([receipt({paidBy:'alex',covers:{sam:'me'}})])).balance,-2400);
});
test('editing or deleting a ledger transaction recalculates without touching receipts',()=>{
 const r=receipt(),e=entry('covered-for-me',300),s=store([r],[e]);
 const edited=saveBalanceEntry(s,{...e,amount:725});assert.equal(alex(edited).balance,475);assert.equal(edited.history[0],r);
 assert.equal(alex(removeBalanceEntry(edited,e.id)).balance,1200);
});
test('older backups without ledger remain valid; deleted or renamed friends retain transactions by ID',()=>{
 const s=store([],[entry('covered-for-me',300)]);const old={...s,ledger:undefined};
 assert.ok(validLedger(old.ledger));assert.equal(alex(old).balance,0);
 assert.equal(alex(renameFriend(s,'alex','Alex Updated')).person.name,'Alex Updated');
 assert.equal(alex({...s,friends:[me,other]}).balance,-300);
 assert.equal(validLedger([entry('payment-received',0)]),false);assert.equal(validLedger([entry('covered-for-me',1.5)]),false);
});
test('receipt edits live-update ledger and preserve manual records',()=>{
 const r=receipt(),s={...store([r],[entry('covered-for-me',300)]),draft:r};
 const edited=autosaveDraft(s,{...r,total:'45.00'});assert.equal(alex(edited).balance,1200);assert.equal(edited.ledger,s.ledger);
});

import {receiptPayments,recordReceiptPayment,undoReceiptPayment,migrateLegacyPayments,allocateLines,type BalanceLine} from './balances.ts';
import {deleteReceipt} from './receiptHistory.ts';
import {receiptImageModel} from './receiptImage.ts';
test('partial payment then Mark paid records only the remainder; repeated clicks do not double-charge',()=>{
 const r=receipt();let s=store([r],[entry('payment-received',500)]);
 assert.equal(receiptPayments(s,r).alex.remaining,700);
 s=recordReceiptPayment(s,r,'alex');
 assert.equal(s.ledger?.at(0)?.amount,700);
 assert.equal(s.ledger?.at(0)?.linkedReceiptId,r.id);
 assert.equal(alex(s).balance,0);assert.equal(receiptPayments(s,r).alex.remaining,0);
 assert.equal(recordReceiptPayment(s,r,'alex'),s);
 const undone=undoReceiptPayment(s,r,'alex');assert.equal(alex(undone).balance,700);
 assert.equal(receiptPayments(undone,r).alex.remaining,700);
});
test('credit applies oldest-first across receipts; direct payment prioritizes chosen receipt',()=>{
 const old=receipt({date:'2026-10-01'}),recent=receipt({date:'2026-11-01'});let s=store([recent,old],[entry('covered-for-me',500)]);
 assert.equal(receiptPayments(s,old).alex.remaining,700);assert.equal(receiptPayments(s,recent).alex.remaining,1200);
 s=recordReceiptPayment(s,recent,'alex');assert.equal(alex(s).balance,700);
 assert.equal(receiptPayments(s,recent).alex.remaining,0);assert.equal(receiptPayments(s,old).alex.remaining,700);
});
test('a full running balance payment settles multiple receipts in viewer and share image',()=>{
 const r1=receipt({date:'2026-09-01'}),r2=receipt({date:'2026-09-02'});const s=store([r2,r1],[entry('payment-received',2400)]);
 assert.equal(alex(s).balance,0);assert.equal(receiptPayments(s,r1).alex.remaining,0);assert.equal(receiptPayments(s,r2).alex.remaining,0);
 assert.equal(recordReceiptPayment(s,r2,'alex'),s);
 const m=receiptImageModel(r1,{alex:receiptPayments(s,r1).alex.remaining});assert.equal(m.rows.find(row=>row.person.id==='alex')?.settled,true);
});
test('opposite-direction receipt and purchase credits offset both directions',()=>{
 const incoming=receipt(),outgoing=receipt({paidBy:'alex',total:'18.00'});let s=store([incoming,outgoing],[entry('covered-for-me',200)]);
 assert.equal(alex(s).balance,400);assert.equal(receiptPayments(s,incoming).alex.remaining,400);assert.equal(receiptPayments(s,outgoing).me.remaining,0);
 s=recordReceiptPayment(s,incoming,'alex');assert.equal(alex(s).balance,0);
 const owed=receipt({paidBy:'alex'});s=store([owed],[entry('payment-sent',500)]);s=recordReceiptPayment(s,owed,'me');assert.equal(s.ledger?.[0].kind,'payment-sent');assert.equal(s.ledger?.[0].amount,700);assert.equal(alex(s).balance,0);
});
test('legacy paid flags migrate once to linked records and preserve the prior running balance',()=>{
 const r=receipt({settled:['alex']}),other=receipt({paidBy:'alex',settled:['me','sam']});const old={...store([r,other],[entry('covered-for-me',300)]),draft:r};
 const before=alex(old).balance;const migrated=migrateLegacyPayments(old);
 assert.equal(alex(migrated).balance,before);
 assert.equal(migrated.ledger?.length,3);assert.deepEqual(migrated.draft.settled,[]);
 assert.deepEqual(migrated.history.find(h=>h.id===other.id)?.settled,['sam']);
 assert.equal(receiptPayments(migrated,migrated.history[0]).alex.remaining,0);
 assert.deepEqual(migrateLegacyPayments(migrated),migrated);
});
test('editing and deleting receipt retain actual payments; excess becomes credit and can offset another receipt',()=>{
 const r=receipt(),s0={...store([r]),draft:r},s=recordReceiptPayment(s0,r,'alex');
 const edited=autosaveDraft(s,{...r,total:'45.00'});assert.equal(receiptPayments(edited,edited.draft).alex.remaining,300);
 const deleted=deleteReceipt(s,r.id);assert.equal(alex(deleted).balance,-1200);assert.equal(deleted.ledger?.length,1);
 const replacement=receipt();const withNew={...deleted,history:[replacement]};assert.equal(receiptPayments(withNew,replacement).alex.remaining,0);
 assert.equal(alex(removeBalanceEntry(withNew,s.ledger![0].id)).balance,1200);
});
test('deleting or editing ordinary payment reverses receipt allocation and reopens receipt',()=>{
 const r=receipt(),e=entry('payment-received',1200),s=store([r],[e]);assert.equal(receiptPayments(s,r).alex.remaining,0);
 assert.equal(receiptPayments(saveBalanceEntry(s,{...e,amount:250}),r).alex.remaining,950);
 assert.equal(receiptPayments(removeBalanceEntry(s,e.id),r).alex.remaining,1200);
});
test('allocation preserves total signed cents and never creates an offset beyond original amount',()=>{
 for(let run=0;run<200;run++){
  const lines:BalanceLine[]=Array.from({length:18},(_,i)=>({id:String(i),date:'2026-12-'+String(1+i).padStart(2,'0'),description:'Example',amount:(i%2===0?1:-1)*((run*123+i*29)%999+1),kind:'receipt'}));
  allocateLines(lines);assert.equal(lines.reduce((s,l)=>s+l.amount,0),lines.reduce((s,l)=>s+(l.remaining??0),0));
  assert.ok(!lines.some(l=>(l.remaining??0)>0)||!lines.some(l=>(l.remaining??0)<0));
  for(const l of lines)assert.equal(l.allocations?.reduce((s,a)=>s+a.amount,0),Math.abs(l.amount)-Math.abs(l.remaining??0));
 }
});
