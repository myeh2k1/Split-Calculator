import {ArrowLeft,Pencil,ReceiptText,CheckCircle2,Share2,AlertCircle,Wallet} from 'lucide-react';
import {calculate,cents,money,type Receipt} from './calc';
import {receiptImageModel} from './receiptImage';
import type {ReceiptPayment} from './balances';

type Props={receipt:Receipt;attachments?:React.ReactNode;onBack:()=>void;onEdit:()=>void;onShare:()=>void;onPayment:(id:string,paid:boolean)=>void;payments:Record<string,ReceiptPayment>;onBalance:(friendId:string)=>void};
export default function ReceiptViewer({receipt:r,onBack,onEdit,onShare,onPayment,payments,onBalance,attachments}:Props){
 const c=calculate(r),payer=r.people.find(p=>p.id===r.paidBy),m=c.balanced?receiptImageModel(r):null;
 const eligible=r.people.filter(p=>p.id!==r.paidBy&&(c.due[p.id]??0)>0);
 const paid=eligible.filter(p=>payments[p.id]?.remaining===0);
 const totalDue=eligible.reduce((sum,p)=>sum+c.due[p.id],0),totalPaid=eligible.reduce((sum,p)=>sum+(payments[p.id]?.paid??0),0);
 return <div className="receipt-viewer">
  <div className="viewer-toolbar"><button className="btn secondary" onClick={onBack}><ArrowLeft size={17}/> History</button><button className="btn primary" onClick={onEdit}><Pencil size={17}/> Edit receipt</button></div>
  <section className="panel viewer-summary"><div className="section-title"><div className="section-icon"><ReceiptText size={20}/></div><div><h2>{r.restaurant||'Untitled receipt'}</h2><small>{r.date} · {r.people.length} people</small></div></div>
  <div className="grand"><span>Grand total</span><strong>{money(c.total??0)}</strong><small>Subtotal {money(c.subtotal??0)} · Tax/tip {money((c.total??0)-(c.subtotal??0))}</small>{payer&&<small>Paid by {payer.name}</small>}</div>
  {c.balanced?<div className="viewer-progress"><div><strong>{paid.length} of {eligible.length} payments settled</strong><span>{money(totalPaid)} settled</span></div><div className="progress"><i style={{width:(totalDue?totalPaid/totalDue*100:100)+'%'}}/></div></div>:<div className="status pending"><AlertCircle size={20}/><div><strong>Incomplete receipt</strong><small>Use Edit receipt to finish the split before tracking payments.</small></div></div>}
  {attachments}
  </section>
  <section className="panel"><div className="section-title"><div className="section-icon"><Wallet size={20}/></div><h2>Payment status</h2></div><p className="muted ledger-note">Payments and purchase credits in Balances automatically reduce your receipt shares. Mark paid records only the remaining amount.</p>
  {!payer&&c.balanced&&<div className="status pending"><AlertCircle size={20}/><div><strong>Choose who paid</strong><small>Edit the receipt and select its payer to track reimbursements.</small></div></div>}{r.people.length===0&&<p className="muted">No participants yet.</p>}
  {r.people.map(p=>{
   const row=m?.rows.find(x=>x.person.id===p.id),due=c.due[p.id]??0,isPayer=p.id===r.paidBy,canMark=c.balanced&&!!payer&&due>0&&!isPayer;
   const status=payments[p.id],checked=canMark&&status?.remaining===0,remaining=status?.remaining??due;
   return <article className="viewer-person" key={p.id}><div className="viewer-person-head"><div><strong>{p.name}</strong>{isPayer?<small>Receipt payer</small>:due===0&&c.balanced?<small>No payment due</small>:<small>{checked?'Paid / offset':canMark&&remaining<due?'Partially settled':c.balanced?'Not paid':'Draft amount'}</small>}</div><b>{money(due)}</b>{canMark&&(checked?<span className="paid-label"><CheckCircle2 size={16}/> Paid</span>:<button className="btn secondary settle-button" onClick={()=>onPayment(p.id,true)}>Mark paid</button>)}</div>
    {canMark&&status&&<div className="receipt-settlement"><div><span>Settled <strong>{money(status.paid)}</strong></span><span>Remaining <strong>{money(remaining)}</strong></span></div><div className="progress"><i style={{width:(due?(status.paid/due)*100:100)+'%'}}/></div><div className="settlement-links">{status.friendId&&<button className="link" onClick={()=>onBalance(status.friendId!)}>View balance activity</button>}{(status.linkedAmount>0||status.legacy)&&<button className="link" onClick={()=>onPayment(p.id,false)}>Undo {status.linkedAmount>0?'receipt payment':'paid status'}</button>}</div></div>}
    {row&&<div className="viewer-items">{row.items.map((item,i)=><div key={i}><span>{item.name}{item.percent!==undefined?' ('+String(item.percent)+'%)':item.count>1?' (1/'+item.count+')':''}</span><span>{money(item.share)}</span></div>)}<div className="viewer-cost"><span>Items {money(row.subtotal)} · Tax/tip {money(row.adjustment)}</span></div>{row.coveredBy&&<small>Covered by {row.coveredBy}: {money(row.own)}</small>}{row.covers.map(v=><small key={v.name}>Covers {v.name}: {money(v.amount)}</small>)}</div>}
   </article>;
  })}</section>
  {!m&&<section className="panel"><h2>Receipt items</h2>{r.items.map(i=><div className="viewer-draft-item" key={i.id}><div><strong>{i.name||'Unnamed item'}</strong><small>{r.people.filter(p=>i.owners.includes(p.id)).map(p=>p.name+(i.shares?' ('+String((i.shares[p.id]??0)/100)+'%)':'')).join(', ')||'Unassigned'}</small></div><b>{money(cents(i.price)??0)}</b></div>)}</section>}
  <button className="btn primary block" disabled={!c.balanced} onClick={onShare}><Share2 size={18}/> Share receipt</button><div className="autosave-note"><CheckCircle2 size={15}/> Payment status saves automatically</div>
 </div>;
}
