import {parseReceiptText,type ScanResult} from './receiptScan.ts';
export type Box={x0:number;y0:number;x1:number;y1:number};
export type OCRWord={text:string;confidence:number;bbox:Box};
export type OCRData={text:string;confidence:number;blocks?:{paragraphs:{lines:{words:OCRWord[]}[]}[]}[]|null};
export type OCRCandidate={text:string;result:ScanResult;score:number;label:string;confidence:number};
export function layoutWords(data:OCRData):{text:string;lines:{text:string;words:OCRWord[]}[]}{
 const words=(data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words))).filter(w=>w.text.trim()&&w.bbox.y1>w.bbox.y0);
 if(!words.length)return {text:data.text,lines:[]};
 const height=words.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b)[Math.floor(words.length/2)];
 const rows:{y:number;words:OCRWord[]}[]=[];
 for(const word of [...words].sort((a,b)=>(a.bbox.y0+a.bbox.y1)-(b.bbox.y0+b.bbox.y1))){
  const y=(word.bbox.y0+word.bbox.y1)/2;
  const row=rows.find(r=>Math.abs(r.y-y)<Math.max(3,height*.52));
  if(row){row.words.push(word);row.y=row.words.reduce((s,w)=>s+(w.bbox.y0+w.bbox.y1)/2,0)/row.words.length;}
  else rows.push({y,words:[word]});
 }
 const lines=rows.sort((a,b)=>a.y-b.y).map(r=>{const words=r.words.sort((a,b)=>a.bbox.x0-b.bbox.x0);return {words,text:words.map(w=>w.text).join(' ')};});
 return {text:lines.map(l=>l.text).join('\n'),lines};
}
const cents=(s:string)=>Math.round(Number(s)*100);
export function candidateScore(r:ScanResult,confidence:number){
 const foundTotal=!!r.subtotal&&!!r.total,sum=r.items.reduce((s,i)=>s+cents(i.price),0);
 const diff=r.subtotal?Math.abs(sum-cents(r.subtotal)):Infinity;
 return confidence*.3+Math.min(24,r.items.length*2)+(r.subtotal?14:0)+(r.total?14:0)+(foundTotal&&diff===0&&r.items.length?50:0)-(Number.isFinite(diff)&&diff>0?Math.min(25,Math.log10(diff+1)*7):0)-(r.items.length?0:35);
}
export function candidates(data:OCRData,label:string):OCRCandidate[]{
 const layout=layoutWords(data);
 return [...new Set([layout.text,data.text])].filter(t=>t.trim()).map(text=>{
  const result=parseReceiptText(text),confidence=Number.isFinite(data.confidence)?data.confidence:0;
  result.items.forEach(item=>{
   const row=layout.lines.find(l=>l.text.toLowerCase().includes(item.name.toLowerCase())&&l.text.replace(/[$,]/g,'').includes(item.price));
   const price=row?.words.filter(w=>w.text.replace(/[$,]/g,'').includes(item.price)).at(-1);
   if(price&&price.confidence<80)item.review=true;
   else if(row&&row.words.some(w=>w.confidence<60))item.review=true;
  });
  return {text,result,score:candidateScore(result,confidence),confidence,label};
 });
}
export function chooseCandidate(all:OCRCandidate[]):OCRCandidate|null{
 const best=[...all].sort((a,b)=>b.score-a.score)[0];if(!best)return null;
 // Mark differing amounts only for matching descriptions, not guessed prices.
 const close=all.filter(c=>c!==best&&c.score>=best.score-28);
 const other=close.flatMap(c=>c.result.items);
 const result={...best.result,items:best.result.items.map(i=>({...i,review:i.review||other.some(j=>j.name.toLowerCase()===i.name.toLowerCase()&&cents(j.price)!==cents(i.price))}))};
 return {...best,result};
}
