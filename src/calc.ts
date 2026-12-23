export type Person={id:string;name:string};
/** Custom shares are stored in hundredths of a percent (10000 = 100%). */
export type Item={id:string;name:string;price:string;owners:string[];shares?:Record<string,number>};
export type Group={id:string;name:string;members:string[]};
export type ReceiptAttachment={id:string;name:string;mime:string;size:number;addedAt:string};
export type Receipt={id:string;restaurant:string;date:string;subtotal:string;total:string;people:Person[];items:Item[];paidBy:string;covers:Record<string,string>;settled?:string[];attachments?:ReceiptAttachment[]};
export type BalanceKind='covered-for-friend'|'covered-for-me'|'payment-received'|'payment-sent';
export type BalanceEntry={id:string;friendId:string;friendName:string;kind:BalanceKind;amount:number;date:string;description:string;linkedReceiptId?:string};
export type Store={friends:Person[];groups:Group[];history:Receipt[];draft:Receipt;ledger?:BalanceEntry[];occasionalFriendIds?:string[]};
export const id=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
export const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
export const fresh=():Receipt=>({id:id(),restaurant:'',date:today(),subtotal:'',total:'',people:[],items:[],paidBy:'',covers:{}});
export function cents(s:string):number|null {
 if(!/^\d{1,7}(\.\d{0,2})?$/.test(s.trim()) && !/^\.\d{1,2}$/.test(s.trim())) return null;
 const [whole='',part='']=s.trim().split('.');
 return Number(whole)*100+Number(part.padEnd(2,'0'));
}
export const money=(c:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const gcd=(a:bigint,b:bigint):bigint=>b?gcd(b,a%b):a;
export function calculate(r:Receipt){
 const subtotal=cents(r.subtotal),total=cents(r.total),people=r.people.map(p=>p.id),validPeople=new Set(people);
 const rows=r.items.map(i=>{
  const assigned=[...new Set(i.owners.filter(o=>validPeople.has(o)))],shareIds=Object.keys(i.shares??{}),shareTotal=Object.values(i.shares??{}).reduce((sum,v)=>sum+v,0);
  const customValid=i.shares!==undefined&&assigned.length>=2&&shareIds.length===assigned.length&&shareIds.every(pid=>assigned.includes(pid))&&Object.values(i.shares).every(v=>Number.isInteger(v)&&v>=0&&v<=10000)&&shareTotal===10000;
  return {...i,c:cents(i.price),assigned,customValid};
 });
 const entered=rows.reduce((sum,i)=>sum+(i.c??0),0),unassigned=rows.filter(i=>i.assigned.length===0).length,invalid=rows.filter(i=>i.c===null||!i.name.trim()).length;
 const invalidShares=rows.filter(i=>i.shares!==undefined&&!i.customValid).length;
 const errors:string[]=[];
 if(subtotal===null||subtotal<=0)errors.push('Enter a positive receipt subtotal.');
 if(total===null||total<=0)errors.push('Enter a positive grand total.');
 if(!people.length)errors.push('Add at least one person.');
 if(!rows.length)errors.push('Add at least one receipt item.');
 if(invalid)errors.push(invalid+' item(s) need a name and valid price.');
 if(unassigned)errors.push(unassigned+' item(s) need to be assigned.');
 if(invalidShares)errors.push(invalidShares+' custom item split(s) must add up to 100%.');
 if(subtotal!==null&&entered!==subtotal)errors.push('Item prices must match the subtotal.');
 const balanced=errors.length===0;
 // All item shares use an exact shared rational denominator. No floating-point monetary rounding.
 let denom=1n;
 for(const row of rows){const n=row.customValid?10000n:BigInt(row.assigned.length||1);denom=denom/gcd(denom,n)*n;}
 const weights=Object.fromEntries(people.map(p=>[p,0n])) as Record<string,bigint>;
 for(const row of rows)for(const p of row.assigned)weights[p]+=row.customValid?BigInt(row.c??0)*BigInt(row.shares![p])*denom/10000n:BigInt(row.c??0)*denom/BigInt(row.assigned.length);
 const base=Object.fromEntries(people.map(p=>[p,0])) as Record<string,number>;
 if(subtotal&&total!==null){
   const div=BigInt(subtotal)*denom;
   const parts=people.map((p,index)=>{const n=weights[p]*BigInt(total);return {p,index,whole:Number(n/div),rem:n%div}});
   for(const part of parts)base[part.p]=part.whole;
   if(balanced){
     let remain=total-parts.reduce((s,p)=>s+p.whole,0);
     parts.sort((a,b)=>a.rem===b.rem?a.index-b.index:a.rem>b.rem?-1:1);
     for(let i=0;i<remain;i++)base[parts[i].p]++;
   }else for(const part of parts)if(part.rem*2n>=div)base[part.p]++;
 }
 const due=Object.fromEntries(people.map(p=>[p,0])) as Record<string,number>;
 for(const p of people){const covering=r.covers[p];due[validPeople.has(covering)?covering:p]+=base[p];}
 const sum=Object.values(due).reduce((s,v)=>s+v,0);
 return {subtotal,total,entered,unassigned,invalid,balanced,errors,base,due,sum,difference:total===null?null:total-sum,multiplier:subtotal&&total!==null?total/subtotal:null};
}
export function shareText(r:Receipt){
 const c=calculate(r), name=(p:string)=>r.people.find(x=>x.id===p)?.name??'';
 const lines=[r.restaurant||'Receipt split',r.date,'',...r.people.map(p=>{
 const items=r.items.filter(i=>i.owners.includes(p.id)).map(i=>i.name+(i.shares?` (${String((i.shares[p.id]??0)/100)}%)`:(i.owners.length>1?' (shared)':''))).join(', ');
 const covered=r.covers[p.id]&&r.covers[p.id]!==p.id?' · covered by '+name(r.covers[p.id]):'';
 return p.name+': '+money(c.due[p.id])+(covered||'')+(items?'\n  '+items:'')+(c.due[p.id]!==c.base[p.id]?'\n  Own share: '+money(c.base[p.id]):'');
 }), '', 'Subtotal: '+money(c.subtotal??0),'Tax / tip / adjustments: '+money((c.total??0)-(c.subtotal??0)), 'Grand total: '+money(c.total??0),'Calculated: '+money(c.sum),c.balanced?'✓ Receipt balanced':'Unbalanced receipt'];
 if(r.paidBy)lines.push('Paid receipt: '+name(r.paidBy),'Send your amount to '+name(r.paidBy)+' (excluding their own share).');
 return lines.join('\n');
}
