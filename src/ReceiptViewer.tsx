import {ArrowLeft,Pencil,ReceiptText,CheckCircle2,Share2,AlertCircle,Wallet} from 'lucide-react';
import {calculate,cents,money,type Receipt} from './calc';
import {receiptImageModel} from './receiptImage';

type Props={receipt:Receipt;onBack:()=>void;onEdit:()=>void;onShare:()=>void;onPayment:(id:string,paid:boolean)=>void};
export default function ReceiptViewer({receipt:r,onBack,onEdit,onShare,onPayment}:Props){
 const c=calculate(r),payer=r.people.find(p=>p.id===r.paidBy),m=c.balanced?receiptImageModel(r):null;
 const eligible=r.people.filter(p=>p.id!==r.paidBy&&(c.due[p.id]??0)>0);
 const paid=eligible.filter(p=>r.settled?.includes(p.id));
 return <div className="receipt-viewer">
  <div className="viewer-toolbar"><button className="btn secondary" onClick={onBack}><ArrowLeft size={17}/> History</button><button className="btn primary" onClick={onEdit}><Pencil size={17}/> Edit receipt</button></div>
  <section className="panel viewer-summary"><div className="section-title"><div className="section-icon"><ReceiptText size={20}/></div><div><h2>{r.restaurant||'Untitled receipt'}</h2><small>{r.date} · {r.people.length} people</small></div></div>
  <div className="grand"><span>Grand total</span><strong>{money(c.total??0)}</strong><small>Subtotal {money(c.subtotal??0)} · Tax/tip {money((c.total??0)-(c.subtotal??0))}</small>{payer&&<small>Paid by {payer.name}</small>}</div>
  {c.balanced?<div className="viewer-progress"><div><strong>{paid.length} of {eligible.length} payments marked paid</strong><span>{money(paid.reduce((sum,p)=>sum+c.due[p.id],0))} marked paid</span></div><div className="progress"><i style={{width:(eligible.length?paid.length/eligible.length*100:100)+'%'}}/></div></div>:<div className="status pending"><AlertCircle size={20}/><div><strong>Incomplete receipt</strong><small>Use Edit receipt to finish the split before tracking payments.</small></div></div>}
  </section>
  <section className="panel"><div className="section-title"><div className="section-icon"><Wallet size={20}/></div><h2>Payment status</h2></div>
  {r.people.length===0&&<p className="muted">No participants yet.</p>}
  {r.people.map(p=>{
   const row=m?.rows.find(x=>x.person.id===p.id),due=c.due[p.id]??0,isPayer=p.id===r.paidBy,canMark=c.balanced&&due>0&&!isPayer;
   const checked=!!r.settled?.includes(p.id)&&canMark;
   return <article className="viewer-person" key={p.id}><div className="viewer-person-head"><div><strong>{p.name}</strong>{isPayer?<small>Receipt payer</small>:due===0&&c.balanced?<small>No payment due</small>:<small>{checked?'Paid':c.balanced?'Not paid':'Draft amount'}</small>}</div><b>{money(due)}</b>{canMark&&<label className={'paid-toggle '+(checked?'settled':'')}><input type="checkbox" checked={checked} onChange={e=>onPayment(p.id,e.target.checked)}/><span>{checked?'Paid':'Mark paid'}</span></label>}</div>
    {row&&<div className="viewer-items">{row.items.map((item,i)=><div key={i}><span>{item.name}{item.count>1?' (1/'+item.count+')':''}</span><span>{money(item.share)}</span></div>)}<div className="viewer-cost"><span>Items {money(row.subtotal)} · Tax/tip {money(row.adjustment)}</span></div>{row.coveredBy&&<small>Covered by {row.coveredBy}: {money(row.own)}</small>}{row.covers.map(v=><small key={v.name}>Covers {v.name}: {money(v.amount)}</small>)}</div>}
   </article>;
  })}</section>
  {!m&&<section className="panel"><h2>Receipt items</h2>{r.items.map(i=><div className="viewer-draft-item" key={i.id}><div><strong>{i.name||'Unnamed item'}</strong><small>{r.people.filter(p=>i.owners.includes(p.id)).map(p=>p.name).join(', ')||'Unassigned'}</small></div><b>{money(cents(i.price)??0)}</b></div>)}</section>}
  <button className="btn primary block" disabled={!c.balanced} onClick={onShare}><Share2 size={18}/> Share receipt</button><div className="autosave-note"><CheckCircle2 size={15}/> Payment status saves automatically</div>
 </div>;
}
