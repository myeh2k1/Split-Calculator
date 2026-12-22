import {calculate,id,today,type Receipt,type BalanceEntry,type BalanceKind,type Store,type Person} from './calc.ts';
export type BalanceLine={id:string;date:string;description:string;amount:number;kind:BalanceKind|'receipt';receiptId?:string;manual?:BalanceEntry;remaining?:number;allocations?:{lineId:string;amount:number;description:string}[]};
export type FriendBalance={person:Person;balance:number;lines:BalanceLine[];receiptTotal:number;manualTotal:number};
export const kinds:Record<BalanceKind,{label:string;direction:1|-1}> = {
 'covered-for-friend':{label:'I bought something for them',direction:1},
 'covered-for-me':{label:'They bought something for me',direction:-1},
 'payment-received':{label:'They paid me back',direction:-1},
 'payment-sent':{label:'I paid them back',direction:1},
};
export function validLedger(value:unknown):value is BalanceEntry[]|undefined{
 if(value===undefined)return true;
 if(!Array.isArray(value))return false;
 const ids=new Set<string>();
 for(const e of value){
  if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||typeof e.friendId!=='string'||!e.friendId||e.friendId==='me'||typeof e.friendName!=='string'||!e.friendName.trim()||typeof e.kind!=='string'||!Object.hasOwn(kinds,e.kind)||!Number.isSafeInteger(e.amount)||e.amount<=0||e.amount>999999999||typeof e.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||typeof e.description!=='string'||!e.description.trim()||(e.linkedReceiptId!==undefined&&(typeof e.linkedReceiptId!=='string'||!e.linkedReceiptId||!['payment-received','payment-sent'].includes(e.kind))))return false;
  ids.add(e.id);
 }
 return true;
}
export function getBalances(s:Store):FriendBalance[]{
 const map=new Map<string,FriendBalance>();
 function ensure(p:Person){
  if(p.id==='me')return;
  let b=map.get(p.id);if(!b){b={person:p,balance:0,lines:[],receiptTotal:0,manualTotal:0};map.set(p.id,b);}
  return b;
 }
 for(const friend of s.friends)ensure(friend);
 const seen=new Set<string>();
 // Include each receipt once. The active draft already lives in history but the
 // fallback makes imported older backups safe, too.
 for(const r of [...s.history,s.draft]){
  if(seen.has(r.id))continue;seen.add(r.id);
  if(!r.paidBy||!r.people.some(p=>p.id===r.paidBy)||!r.people.some(p=>p.id==='me'))continue;
  const c=calculate(r);if(!c.balanced)continue;
  const add=(p:Person,amount:number)=>{if(!amount)return;const b=ensure(p);if(!b)return;b.lines.push({id:'receipt:'+r.id+':'+p.id,date:r.date,description:r.restaurant.trim()||'Untitled receipt',amount,kind:'receipt',receiptId:r.id});b.receiptTotal+=amount;};
  if(r.paidBy==='me'){
   for(const p of r.people)if(p.id!=='me'&&!r.settled?.includes(p.id))add(p,c.due[p.id]??0);
  }else if(!r.settled?.includes('me')){
   const payer=r.people.find(p=>p.id===r.paidBy)!;add(payer,-(c.due.me??0));
  }
 }
 for(const entry of s.ledger??[]){
  const b=ensure({id:entry.friendId,name:entry.friendName});if(!b)continue;
  const amount=entry.amount*kinds[entry.kind].direction;
  b.lines.push({id:entry.id,date:entry.date,description:entry.description,amount,kind:entry.kind,manual:entry});b.manualTotal+=amount;
 }
 for(const b of map.values()){b.balance=b.receiptTotal+b.manualTotal;allocateLines(b.lines);b.lines.sort((a,b)=>b.date.localeCompare(a.date));}
 return [...map.values()].sort((a,b)=>Math.abs(b.balance)-Math.abs(a.balance)||a.person.name.localeCompare(b.person.name));
}
export function saveBalanceEntry(s:Store,entry:BalanceEntry):Store{
 if(!validLedger([entry]))return s;
 const ledger=s.ledger??[];
 return {...s,ledger:ledger.some(e=>e.id===entry.id)?ledger.map(e=>e.id===entry.id?entry:e):[entry,...ledger]};
}
export function removeBalanceEntry(s:Store,id:string):Store{return {...s,ledger:(s.ledger??[]).filter(e=>e.id!==id)};}
export const balanceLabel=(amount:number)=>amount>0?'To receive':amount<0?'To pay':'Completed';
export const lineLabel=(line:BalanceLine)=>line.kind==='receipt'?'Receipt share':line.manual?.linkedReceiptId?'Receipt payment':kinds[line.kind].label;

/** One source of truth: actual obligations and transactions. Match opposite
 * directions in integer cents. Direct receipt payments are allocated first;
 * residual amounts offset the oldest opposite obligations. */
export function allocateLines(lines:BalanceLine[]):void{
 for(const line of lines){line.remaining=line.amount;line.allocations=[];}
 const order=new Map(lines.map((l,i)=>[l.id,i]));
 const oldest=[...lines].sort((a,b)=>a.date.localeCompare(b.date)||Number(b.kind==='receipt')-Number(a.kind==='receipt')||(order.get(b.id)??0)-(order.get(a.id)??0));
 const match=(a:BalanceLine,b:BalanceLine)=>{
  if(!a.remaining||!b.remaining||Math.sign(a.remaining)===Math.sign(b.remaining))return;
  const n=Math.min(Math.abs(a.remaining),Math.abs(b.remaining));
  a.remaining-=Math.sign(a.remaining)*n;b.remaining-=Math.sign(b.remaining)*n;
  a.allocations!.push({lineId:b.id,amount:n,description:b.description});b.allocations!.push({lineId:a.id,amount:n,description:a.description});
 };
 for(const entry of oldest)if(entry.manual?.linkedReceiptId){
  const target=lines.find(l=>l.kind==='receipt'&&l.receiptId===entry.manual!.linkedReceiptId);if(target)match(entry,target);
 }
 const positive=oldest.filter(l=>(l.remaining??0)>0),negative=oldest.filter(l=>(l.remaining??0)<0);
 let i=0,j=0;while(i<positive.length&&j<negative.length){match(positive[i],negative[j]);if(!positive[i].remaining)i++;if(!negative[j].remaining)j++;}
}
export function personalFriend(r:Receipt,debtor:string):Person|undefined{
 if(!r.people.some(p=>p.id==='me')||!r.paidBy||debtor===r.paidBy)return undefined;
 if(r.paidBy==='me')return r.people.find(p=>p.id===debtor&&p.id!=='me');
 if(debtor==='me')return r.people.find(p=>p.id===r.paidBy);
}
export type ReceiptPayment={due:number;remaining:number;paid:number;linkedAmount:number;friendId?:string;legacy:boolean};
export function receiptPayments(s:Store,r:Receipt,balances=getBalances(s)):Record<string,ReceiptPayment>{
 const c=calculate(r),out:Record<string,ReceiptPayment>=Object.create(null);
 if(!c.balanced||!r.people.some(p=>p.id===r.paidBy))return out;
 for(const p of r.people){
  if(p.id===r.paidBy||!(c.due[p.id]>0))continue;
  const due=c.due[p.id],friend=personalFriend(r,p.id),legacy=!!r.settled?.includes(p.id);
  const b=friend?balances.find(b=>b.person.id===friend.id):undefined;
  const line=b?.lines.find(l=>l.kind==='receipt'&&l.receiptId===r.id);
  const linkedAmount=(s.ledger??[]).filter(e=>e.friendId===friend?.id&&e.linkedReceiptId===r.id&&e.kind===(r.paidBy==='me'?'payment-received':'payment-sent')).reduce((sum,e)=>sum+e.amount,0);
  const remaining=legacy?0:line?Math.abs(line.remaining??line.amount):due;
  out[p.id]={due,remaining,paid:due-remaining,linkedAmount,friendId:friend?.id,legacy};
 }
 return out;
}
/** Convert prior personal paid flags to linked actual payment events once.
 * This preserves the old net balance and supports undo from either screen. */
export function migrateLegacyPayments(s:Store):Store{
 let ledger=[...(s.ledger??[])];const updated=new Map<string,Receipt>();
 for(const r of [...s.history,s.draft]){
  if(updated.has(r.id))continue;
  const c=calculate(r);let settled=r.settled??[];
  if(c.balanced&&r.paidBy){
   const converted=settled.filter(pid=>personalFriend(r,pid)&&c.due[pid]>0);
   for(const pid of converted){
    const friend=personalFriend(r,pid)!;const eventId='legacy-receipt:'+r.id+':'+pid;
    if(!ledger.some(e=>e.id===eventId))ledger.push({id:eventId,friendId:friend.id,friendName:friend.name,kind:r.paidBy==='me'?'payment-received':'payment-sent',amount:c.due[pid],date:r.date&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:today(),description:'Payment · '+(r.restaurant||'Receipt'),linkedReceiptId:r.id});
   }
   if(converted.length)settled=settled.filter(pid=>!converted.includes(pid));
  }
  updated.set(r.id,settled.length===(r.settled??[]).length?r:{...r,settled});
 }
 return {...s,ledger,history:s.history.map(r=>updated.get(r.id)!),draft:updated.get(s.draft.id)!};
}
/** Only personal obligations are linked to the tab; unrelated third-party
 * payments keep their existing simple status. */
export function recordReceiptPayment(s:Store,r:Receipt,debtor:string):Store{
 const friend=personalFriend(r,debtor),status=receiptPayments(s,r)[debtor];
 if(!friend||!status||status.remaining<=0)return s;
 return saveBalanceEntry(s,{id:id(),friendId:friend.id,friendName:friend.name,kind:r.paidBy==='me'?'payment-received':'payment-sent',amount:status.remaining,date:today(),description:'Payment · '+(r.restaurant||'Receipt'),linkedReceiptId:r.id});
}
export function undoReceiptPayment(s:Store,r:Receipt,debtor:string):Store{
 const friend=personalFriend(r,debtor);if(!friend)return s;
 const kind=r.paidBy==='me'?'payment-received':'payment-sent';
 return {...s,ledger:(s.ledger??[]).filter(e=>!(e.friendId===friend.id&&e.linkedReceiptId===r.id&&e.kind===kind))};
}
