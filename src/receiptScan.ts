export type ScanItem={name:string;price:string;review?:boolean;reviewName?:boolean;reviewPrice?:boolean;scanBox?:{x:number;y:number;width:number;height:number}};
export type ScanResult={restaurant:string;date:string;subtotal:string;total:string;items:ScanItem[];warnings:string[]};
// Only explicit decimal amounts are extracted. OCR is never authoritative.
const amount=/(?:[-−]\s*|\(\s*)?\$?\s*\d{1,3}(?:,\d{3})+\.\d{2}\)?|(?:[-−]\s*|\(\s*)?\$?\s*\d+\.\d{2}\)?/g;
const normalize=(s:string)=>s.replace(/[$,\s]/g,'');
export function parseReceiptText(raw:string):ScanResult{
 const result:ScanResult={restaurant:'',date:'',subtotal:'',total:'',items:[],warnings:[]};
 const lines=raw.split(/\r?\n/).map(l=>l.replace(/[^\x20-\x7E]/g,' ').trim().replace(/\s+/g,' ')).filter(Boolean);
 let pending='',totalPriority=0,afterSubtotal=false,afterTotal=false,negative=false;
 for(const line of lines){
  const date=line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/);
  const iso=line.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if(!result.date&&(iso||date)){
   const y=iso?+iso[1]:date![3].length===2?2000+ +date![3]:+date![3],m=+(iso?iso[2]:date![1]),d=+(iso?iso[3]:date![2]);
   const dt=new Date(Date.UTC(y,m-1,d));if(dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d)result.date=dt.toISOString().slice(0,10);
  }
  const matches=[...line.matchAll(amount)].filter(m=>!line.slice(m.index!+m[0].length).trimStart().startsWith('%'));
  const last=matches.at(-1);
  let label=(last?line.slice(0,matches[0].index):line).trim().replace(/[:.\s]+$/,'');
  if(last&&pending){if(!label)label=pending;else if(!/^\d+\s/.test(label))label=pending+' '+label;}
  const price=last?normalize(last[0]):'';
  const tail=last?line.slice(last.index!+last[0].length).trim():'';
  const isSubtotal=/\bsub\s*total\b|\bnet sales\b/i.test(label);
  const isTotal=/^(?:grand\s*total|(?:amount|balance|total)\s*due|(?:final |receipt |order |check )?total|total\s*(?:sale|paid|amount))\s*[:.]?$/i.test(label);
  const skip=/^(?:sales\s+tax|tax\b|tip\b|gratuity\b|suggested\b|service\s*(?:charge|fee)|surcharge|large\s+party\b|fees?\b|discount\b|coupon\b|savings\b|rounding\b|cash\b|change\b|credit\b|debit\b|visa\b|mastercard\b|amex\b|payment\b|tender\b|card\b|total\s*(?:items|savings|tax|discount)|auth\b|server\b|table\b|order\s*(?:#|no|number)|check\s*(?:#|no|number)|guest\b|phone\b|tel\b|thanks?\b|thank you\b|welcome\b|www\.|https?:)/i.test(label);
  const metadata=!!(date||iso||/\b\d{1,2}:\d{2}\b|\b\d{3}[- ]\d{3}[- ]\d{4}\b|\b\d{5}(?:-\d{4})?$|^\d+\s+.+\b(?:street|st|road|rd|ave|avenue|blvd|way|drive|dr)\b/i.test(line));
  if(!last){
   if(!result.restaurant&&!skip&&!metadata&&!isSubtotal&&!isTotal&&/[a-z]{2}/i.test(line))result.restaurant=line;
   pending=metadata?'':label;continue;
  }
  pending='';
  if(!label||!/[a-z]/i.test(label))continue;
  if(/^[-−(]/.test(price)||/^-/.test(tail)){negative=true;continue;}
  if(isSubtotal){result.subtotal=price;afterSubtotal=true;continue;}
  if(isTotal){
   const priority=/grand|final|due|paid/i.test(label)?2:1;
   if(priority>=totalPriority){result.total=price;totalPriority=priority;}
   afterTotal=true;continue;
  }
  if(skip||metadata||afterSubtotal||afterTotal)continue;
  if(tail&&!/^(?:[A-Z*]|[A-Z]{1,2}\s*)$/i.test(tail))continue;
  result.items.push({name:label.replace(/^\d+\s*[x×]\s*/i,'').replace(/^\d+\s+(?=[A-Za-z])/,'').trim(),price});
 }
 if(negative)result.warnings.push('Negative amounts or discounts need manual review; item prices cannot be negative.');
 if(!result.subtotal||!result.total)result.warnings.push('Subtotal or grand total was not recognized. Enter it from the receipt.');
 if(!result.items.length)result.warnings.push('No item prices recognized. Add rows manually or try a sharper photo.');
 if(result.subtotal&&Math.round(result.items.reduce((s,i)=>s+Number(i.price)*100,0))!==Math.round(Number(result.subtotal)*100))result.warnings.push('Detected item prices do not match the subtotal. Check for missing items, quantities, discounts or OCR errors.');
 return result;
}
