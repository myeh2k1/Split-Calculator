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
export function candidates(data:OCRData,label:string,imageWidth=0,imageHeight=0):OCRCandidate[]{
 const layout=layoutWords(data);
 return [...new Set([layout.text,data.text])].filter(t=>t.trim()).map(text=>{
  const result=parseReceiptText(text),confidence=Number.isFinite(data.confidence)?data.confidence:0;
  result.items.forEach(item=>{
   const rows=layout.lines.filter(l=>l.text.replace(/[$,]/g,'').includes(item.price));
   const row=rows.find(l=>l.text.toLowerCase().includes(item.name.toLowerCase()))??rows[0];
   const price=row?.words.filter(w=>w.text.replace(/[$,]/g,'').includes(item.price)).at(-1);
   const nameWords=row?.words.filter(w=>!price||w.bbox.x1<=price.bbox.x0);
   if(row&&imageWidth>0&&imageHeight>0){
    const rowIndex=layout.lines.indexOf(row),boxLines=[row];
    if(rowIndex>0&&!/^\d+\s/.test(row.text.trim())&&!/\d+\.\d{2}/.test(layout.lines[rowIndex-1].text))boxLines.unshift(layout.lines[rowIndex-1]);
    const boxWords=boxLines.flatMap(l=>l.words);
    if(boxWords.length){const x0=Math.min(...boxWords.map(w=>w.bbox.x0)),y0=Math.min(...boxWords.map(w=>w.bbox.y0)),x1=Math.max(...boxWords.map(w=>w.bbox.x1)),y1=Math.max(...boxWords.map(w=>w.bbox.y1));item.scanBox={x:x0/imageWidth,y:y0/imageHeight,width:(x1-x0)/imageWidth,height:(y1-y0)/imageHeight};}
   }
   item.reviewName=!row||!row.text.toLowerCase().includes(item.name.toLowerCase())||!nameWords?.length||nameWords.some(w=>w.confidence<68)||confidence<55;
   item.reviewPrice=!price||price.confidence<82||confidence<55;
   item.review=item.reviewName||item.reviewPrice;
  });
  return {text,result,score:candidateScore(result,confidence),confidence,label};
 });
}
export function chooseCandidate(all:OCRCandidate[]):OCRCandidate|null{
 const best=[...all].sort((a,b)=>b.score-a.score)[0];if(!best)return null;
 // Mark candidate disagreements so the review form points at uncertain fields.
 const close=all.filter(c=>c!==best&&c.score>=best.score-28);
 const other=close.flatMap(c=>c.result.items);
 const result={...best.result,items:best.result.items.map(i=>{
  const sameName=other.filter(j=>j.name.toLowerCase()===i.name.toLowerCase());
  const samePrice=other.filter(j=>cents(j.price)===cents(i.price));
  const reviewPrice=!!i.reviewPrice||sameName.some(j=>cents(j.price)!==cents(i.price));
  const reviewName=!!i.reviewName||samePrice.some(j=>j.name.toLowerCase()!==i.name.toLowerCase());
  return {...i,reviewName,reviewPrice,review:reviewName||reviewPrice};
 })};
 return {...best,result};
}
