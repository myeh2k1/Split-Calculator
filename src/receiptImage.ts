import {calculate,cents,money,type Receipt} from './calc.ts';

export function receiptImageModel(r:Receipt,remaining?:Record<string,number>){
 const c=calculate(r);
 if(!c.balanced)throw new Error('Balance your receipt before sharing.');
 const personIds=r.people.map(p=>p.id);
 const rows=r.people.map(p=>({person:p,items:[] as {name:string;share:number;full:number;count:number;percent?:number}[],subtotal:0,adjustment:0,own:c.base[p.id],due:c.due[p.id],remaining:remaining?.[p.id]??(r.settled?.includes(p.id)?0:c.due[p.id]),settled:remaining?.[p.id]===0||!!r.settled?.includes(p.id),coveredBy:'',covers:[] as {name:string;amount:number}[]}));
 // Round each item's original cost to integer-cent shares. The tax/tip line
 // includes any tiny difference between these shares and exact final allocation.
 for(const item of r.items){
   const owners=personIds.filter(p=>item.owners.includes(p)), amount=cents(item.price)!;
   const custom=!!item.shares&&owners.length>=2&&owners.every(p=>Number.isInteger(item.shares?.[p])&&item.shares![p]>=0)&&owners.reduce((sum,p)=>sum+(item.shares?.[p]??0),0)===10000&&Object.keys(item.shares).length===owners.length;
   const allocations=custom?owners.map((p,index)=>({p,index,share:Math.floor(amount*item.shares![p]/10000),remainder:(amount*item.shares![p])%10000})):owners.map((p,index)=>({p,index,share:Math.floor(amount/owners.length),remainder:amount%owners.length}));
   if(custom){let left=amount-allocations.reduce((sum,row)=>sum+row.share,0);const order=[...allocations].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);for(let i=0;i<left;i++)order[i].share++;}
   else for(let i=0;i<amount%owners.length;i++)allocations[i].share++;
   owners.forEach((p,index)=>{
     const row=rows.find(x=>x.person.id===p)!;
     const allocation=allocations[index],share=allocation.share;
     row.items.push({name:item.name,share,full:amount,count:owners.length,...(custom?{percent:item.shares![p]/100}:{})});row.subtotal+=share;
   });
 }
 for(const row of rows){
   row.adjustment=row.own-row.subtotal;
   const covered=r.people.find(p=>p.id===r.covers[row.person.id]&&p.id!==row.person.id);
   row.coveredBy=covered?.name??'';
   row.covers=rows.filter(other=>other.person.id!==row.person.id&&r.covers[other.person.id]===row.person.id).map(other=>({name:other.person.name,amount:other.own}));
 }
 const payer=r.people.find(p=>p.id===r.paidBy);
 return {restaurant:r.restaurant.trim()||'Receipt split',date:r.date,subtotal:c.subtotal!,total:c.total!,adjustments:c.total!-c.subtotal!,rows,payer,transferTotal:payer?c.total!-c.due[payer.id]:null};
}

type Ctx=CanvasRenderingContext2D;
type Block={height:number;draw:(ctx:Ctx,x:number,y:number)=>void};
type PersonRow=ReturnType<typeof receiptImageModel>['rows'][number];
const palette={paper:'#f6f5ee',card:'#fffefa',forest:'#315644',ink:'#293c33',muted:'#68786b',soft:'#e4ecdf',line:'#dce4d7'};
const OUTPUT_W=720,MAX_H=1280,PIXEL_SCALE=1.5;
function font(c:Ctx,size:number,weight=400){c.font=(weight>=600?'bold':'normal')+' '+size+'px Arial, sans-serif';}
function text(c:Ctx,s:string,x:number,y:number,size:number,weight=400,color=palette.ink,align:CanvasTextAlign='left'){
 font(c,size,weight);c.fillStyle=color;c.textAlign=align;c.textBaseline='top';c.fillText(s,x,y);
}
function wrap(c:Ctx,s:string,width:number,size:number,weight=400){
 font(c,size,weight);const lines:string[]=[];let line='';
 for(const word of s.replace(/\s+/g,' ').trim().split(' ')){
  if(c.measureText(word).width>width){
   if(line){lines.push(line);line='';}
   for(const ch of Array.from(word)){if(line&&c.measureText(line+ch).width>width){lines.push(line);line='';}line+=ch;}
  }else if(!line)line=word;
  else if(c.measureText(line+' '+word).width<=width)line+=' '+word;
  else{lines.push(line);line=word;}
 }
 if(line||!lines.length)lines.push(line);return lines;
}
function box(c:Ctx,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
 c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1.4;c.stroke();}
}
function line(c:Ctx,x:number,y:number,w:number){c.fillStyle=palette.line;c.fillRect(x,y,w,1.3);}
function moneyWidth(c:Ctx,values:number[],size:number,weight=700){font(c,size,weight);return Math.max(0,...values.map(v=>c.measureText(money(v)).width));}

/** Fixed portrait envelope: one image, at most 1080 × 1920 px. The layout
 * widens/reflows dense receipts rather than slicing or discarding content. */
export function renderReceiptImage(r:Receipt,remaining?:Record<string,number>):string {
 const m=receiptImageModel(r,remaining),ctx0=document.createElement('canvas').getContext('2d');
 if(!ctx0)throw new Error('Image rendering unavailable.');
 const date=m.date?new Date(m.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
 function makeLayout(w:number,columns:number){
  const margin=22,inner=w-margin*2,gap=12,cardWidth=(inner-(columns-1)*gap)/columns;
  const title=wrap(ctx0!,m.restaurant,inner,34,700);
  const payerLine=m.payer?'Paid by '+m.payer.name+' · Payment status shown below':'Bill payer not selected · Amounts owed below';
  const payer=wrap(ctx0!,payerLine,inner,20,600);
  const headerH=24+title.length*39+28+95+payer.length*25+17;
  const cards:Block[]=m.rows.map(row=>makeCard(row,cardWidth));
  const groups:Block[][]=[];
  for(let i=0;i<cards.length;i+=columns)groups.push(cards.slice(i,i+columns));
  const footerLines=wrap(ctx0!,'Balanced · Tax / tip includes cent rounding. Shared items show your portion.',inner,18,500);
  const height=headerH+groups.reduce((n,g)=>n+Math.max(...g.map(c=>c.height))+gap,0)+footerLines.length*23+25;
  return {w,height,draw(c:Ctx){
   let y=20;
   title.forEach(s=>{text(c,s,margin,y,34,700,palette.forest);y+=39;});
   text(c,[date,m.rows.length+' people'].filter(Boolean).join('  ·  '),margin,y,20,500,palette.muted);y+=32;
   box(c,margin,y,inner,82,15,palette.forest);
   const columns= ['Subtotal','Tax / tip','Grand total'];
   const values=[m.subtotal,m.adjustments,m.total];
   const metricW=inner/3;
   columns.forEach((label,i)=>{
    const left=margin+metricW*i+16;
    text(c,label,left,y+13,19,600,'#dce9d8');
    const available=metricW-28;
    font(c,29,700);const size=Math.min(29,29*available/Math.max(1,c.measureText(money(values[i])).width));
    text(c,money(values[i]),left,y+38,size,700,'#ffffff');
    if(i>0){c.fillStyle='#658574';c.fillRect(margin+metricW*i,y+14,1,54);}
   });
   y+=94;
   payer.forEach(s=>{text(c,s,margin,y,20,600,palette.forest);y+=25;});
   y+=10;
   for(const g of groups){
    g.forEach((card,i)=>card.draw(c,margin+i*(cardWidth+gap),y));
    y+=Math.max(...g.map(c=>c.height))+gap;
   }
   footerLines.forEach(s=>{text(c,s,margin,y,18,500,palette.muted);y+=23;});
  }};
 }
 function makeCard(row:PersonRow,w:number):Block{
  const pad=14,inside=w-pad*2;
  const amountW=moneyWidth(ctx0!,[row.due,row.own,row.subtotal,row.adjustment,...row.items.map(i=>i.share),...row.covers.map(i=>i.amount)],24);
  const labelWidth=Math.max(80,inside-amountW-16);
  const ownNote=m.payer?.id===row.person.id?'Receipt payer':row.due===0?'Nothing to send':row.settled?'Paid':row.remaining<row.due?'Remaining '+money(row.remaining):m.payer?'Send':'Owes';
  font(ctx0!,18,500);const noteWidth=ctx0!.measureText(ownNote).width;
  const nameLines=wrap(ctx0!,row.person.name,Math.max(80,inside-Math.max(moneyWidth(ctx0!,[row.due],28),noteWidth)-12),26,700);
  const headHeight=Math.max(nameLines.length*31,33+20);
  const rows=row.items.map(i=>({
    label:i.name+(i.percent!==undefined?' ('+String(i.percent)+'%)':i.count>1?' (1/'+i.count+')':''),
    share:i.share,
  }));
  const itemLines=rows.map(v=>({...v,lines:wrap(ctx0!,v.label,labelWidth,22,500)}));
  const itemHeight=itemLines.length?itemLines.reduce((sum,v)=>sum+v.lines.length*27+2,0):25;
  const notes=[{label:'Items '+money(row.subtotal)+'  ·  Tax/tip '+money(row.adjustment),bold:false}];
  if(row.coveredBy||row.covers.length)notes.push({label:'Own share '+money(row.own),bold:true});
  if(row.coveredBy)notes.push({label:'Covered by '+row.coveredBy+' (−'+money(row.own)+')',bold:false});
  for(const cover of row.covers)notes.push({label:'Covers '+cover.name+' (+'+money(cover.amount)+')',bold:false});
  const noteLines=notes.flatMap(v=>wrap(ctx0!,v.label,inside,20,v.bold?700:500).map(label=>({label,bold:v.bold})));
  const h=pad+headHeight+8+itemHeight+7+noteLines.length*25+pad;
  return {height:h,draw(c,x,y){
   box(c,x,y,w,h,15,palette.card,palette.line);
   const L=x+pad,R=x+w-pad;
   let p=y+pad;
   nameLines.forEach((s,i)=>text(c,s,L,p+i*31,26,700,palette.forest));
   text(c,money(row.due),R,p,28,700,palette.forest,'right');
   text(c,ownNote,R,p+34,18,500,palette.muted,'right');
   p+=headHeight+1;line(c,L,p,inside);p+=7;
   if(!itemLines.length){text(c,'No items assigned',L,p,21,400,palette.muted);p+=25;}
   for(const item of itemLines){
    item.lines.forEach((s,i)=>text(c,s,L,p+i*27,22,500));
    text(c,money(item.share),R,p,22,600,palette.ink,'right');
    p+=item.lines.length*27+2;
   }
   p+=7;
   for(const n of noteLines){text(c,n.label,L,p,20,n.bold?700:500,palette.muted);p+=25;}
  }};
 }
 // Prefer one column at readable size. For dense receipts try two or three
 // columns and a wider logical canvas, then downscale to the portrait frame.
 let layout=makeLayout(OUTPUT_W,1);
 for(let i=0;i<16;i++){
  const w=Math.round(OUTPUT_W*Math.pow(1.16,i)),candidateColumns=[1,2,3].filter(n=>n<=m.rows.length&&(w-44-(n-1)*12)/n>=326);
  const options=candidateColumns.map(n=>makeLayout(w,n));
  const fitting=options.find(l=>l.height*OUTPUT_W/w<=MAX_H);
  if(fitting){layout=fitting;break;}
  layout=options.reduce((a,b)=>a.height<b.height?a:b);
 }
 const fit=Math.min(OUTPUT_W/layout.w,MAX_H/layout.height);
 const h=Math.min(MAX_H,Math.ceil(layout.height*fit));
 const canvas=document.createElement('canvas');canvas.width=OUTPUT_W*PIXEL_SCALE;canvas.height=Math.ceil(h*PIXEL_SCALE);
 const c=canvas.getContext('2d');if(!c)throw new Error('Cannot render image.');
 c.scale(PIXEL_SCALE,PIXEL_SCALE);c.fillStyle=palette.paper;c.fillRect(0,0,OUTPUT_W,h);
 c.translate((OUTPUT_W-layout.w*fit)/2,0);c.scale(fit,fit);layout.draw(c);
 const image=canvas.toDataURL('image/png');if(!image.startsWith('data:image/png;base64,'))throw new Error('Could not export receipt image.');
 return image;
}
