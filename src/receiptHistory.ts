import {fresh,calculate,type Receipt,type Store} from './calc.ts';

/** An untouched empty editor is not a receipt. */
export function hasReceiptContent(r:Receipt):boolean {
 return !!(r.restaurant.trim()||r.subtotal.trim()||r.total.trim()||r.items.length||r.people.length||r.paidBy||r.attachments?.length);
}
/** Capture the latest snapshot once, regardless of balance or completion. */
export function autosaveDraft(s:Store,draft:Receipt=s.draft):Store {
 // A changed amount or payment recipient must not inherit a stale paid flag.
 if(draft!==s.draft&&draft.id===s.draft.id&&s.draft.settled?.length){
  const previous=calculate(s.draft),next=calculate(draft);
  draft={...draft,settled:previous.balanced&&next.balanced&&s.draft.paidBy===draft.paidBy
   ?s.draft.settled.filter(id=>id!==draft.paidBy&&(next.due[id]??0)>0&&previous.due[id]===next.due[id]):[]};
 }
 const exists=s.history.some(h=>h.id===draft.id);
 const history=exists||hasReceiptContent(draft)
  ? [draft,...s.history.filter(h=>h.id!==draft.id)]
  : s.history;
 return {...s,draft,history};
}
export function startReceipt(s:Store):Store {
 return {...autosaveDraft(s),draft:fresh()};
}
export function resumeReceipt(s:Store,receiptId:string):Store {
 const saved=autosaveDraft(s);
 const receipt=saved.history.find(h=>h.id===receiptId);
 return receipt?autosaveDraft(saved,structuredClone(receipt)):saved;
}
export function deleteReceipt(s:Store,receiptId:string):Store {
 return {...s,history:s.history.filter(h=>h.id!==receiptId),draft:s.draft.id===receiptId?fresh():s.draft};
}

/** Change only settlement status, independently of receipt editing. */
export function setPaymentStatus(s:Store,receiptId:string,personId:string,paid:boolean):Store {
 const r=s.history.find(h=>h.id===receiptId);
 if(!r)return s;
 const c=calculate(r);
 if(!c.balanced||personId===r.paidBy||!(c.due[personId]>0))return s;
 const ids=new Set(r.settled??[]);
 if(paid)ids.add(personId);else ids.delete(personId);
 const updated={...r,settled:[...ids]};
 return {...s,history:s.history.map(h=>h.id===receiptId?updated:h),draft:s.draft.id===receiptId?updated:s.draft};
}
export function renameFriend(s:Store,friendId:string,name:string):Store{
 const trimmed=name.trim();
 if(!trimmed||s.friends.some(p=>p.id!==friendId&&p.name.toLowerCase()===trimmed.toLowerCase()))return s;
 const friends=s.friends.map(p=>p.id===friendId?{...p,name:trimmed}:p);
 const draft=s.draft.people.some(p=>p.id===friendId)?{...s.draft,people:s.draft.people.map(p=>p.id===friendId?{...p,name:trimmed}:p)}:s.draft;
 return autosaveDraft({...s,friends},draft);
}
