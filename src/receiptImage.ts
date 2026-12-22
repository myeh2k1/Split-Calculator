import {calculate,cents,money,type Receipt} from './calc.ts';

export function receiptImageModel(r:Receipt){
 const c=calculate(r);
 if(!c.balanced)throw new Error('Balance your receipt before sharing.');
 const personIds=r.people.map(p=>p.id);
 const rows=r.people.map(p=>({person:p,items:[] as {name:string;share:number;full:number;count:number}[],subtotal:0,adjustment:0,own:c.base[p.id],due:c.due[p.id],coveredBy:'',covers:[] as {name:string;amount:number}[]}));
 // Round each item's original cost to integer-cent shares. The tax/tip line
 // includes any tiny difference between these shares and exact final allocation.
 for(const item of r.items){
   const owners=personIds.filter(p=>item.owners.includes(p)), amount=cents(item.price)!;
   const floor=Math.floor(amount/owners.length), extra=amount%owners.length;
   owners.forEach((p,index)=>{
     const row=rows.find(x=>x.person.id===p)!;
     const share=floor+(index<extra?1:0);
     row.items.push({name:item.name,share,full:amount,count:owners.length});row.subtotal+=share;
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
type Block={height:number;draw:(ctx:Ctx,y:number)=>void};
const palette={paper:'#f6f5ee',card:'#fffefa',forest:'#315644',ink:'#293c33',muted:'#68786b',soft:'#e4ecdf',line:'#e0e5d9'};
const W=720, margin=36, inner=W-margin*2, cardPad=24, L=margin+cardPad, R=W-L;
function font(ctx:Ctx,size:number,weight=400){ctx.font=(weight>=600?'bold':'normal')+' '+size+'px Arial, sans-serif';}
function text(ctx:Ctx,s:string,x:number,y:number,size:number,weight=400,color=palette.ink,align:CanvasTextAlign='left'){font(ctx,size,weight);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(s,x,y);}
function wrapped(ctx:Ctx,s:string,width:number,size:number,weight=400){
 font(ctx,size,weight); const lines:string[]=[];let line='';
 for(const word of s.replace(/\s+/g,' ').trim().split(' ')){
   if(ctx.measureText(word).width>width){
     if(line){lines.push(line);line='';}
     for(const ch of Array.from(word)){if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line='';}line+=ch;}
   }else if(!line)line=word;
   else if(ctx.measureText(line+' '+word).width<=width)line+=' '+word;
   else{lines.push(line);line=word;}
 }
 if(line||!lines.length)lines.push(line);return lines;
}
function box(ctx:Ctx,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string){
 ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
}
function line(ctx:Ctx,x:number,y:number,w:number){ctx.fillStyle=palette.line;ctx.fillRect(x,y,w,1.5);}
type PersonRow=ReturnType<typeof receiptImageModel>['rows'][number];

export function renderReceiptImages(r:Receipt):string[]{
 const m=receiptImageModel(r);
 const measuring=document.createElement('canvas').getContext('2d');
 if(!measuring)throw new Error('Image rendering unavailable.');
 const ctx0=measuring;
 const blocks:Block[]=[];
 const titleLines=wrapped(ctx0,m.restaurant,inner,40,750);
 const date=m.date?new Date(m.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
 const payerText=m.payer?'Paid by '+m.payer.name+' · Reimburse '+m.payer.name+' for amounts marked “Send”.':'Bill payer not selected';
 const payerLines=wrapped(ctx0,payerText,inner-48,21,600);
 const headerH=108+titleLines.length*48;
 const drawHeader=(c:Ctx, page:number,count:number)=>{
  text(c,'SPLIT',margin,28,21,800,palette.forest);
  text(c,'Receipt breakdown',W-margin,28,21,600,palette.muted,'right');
  titleLines.forEach((s,i)=>text(c,s,margin,68+i*48,40,750));
  text(c,[date,m.rows.length+' people',count>1?'Page '+page+' of '+count:''].filter(Boolean).join('   ·   '),margin,72+titleLines.length*48,21,500,palette.muted);
 };
 const coverH=244+payerLines.length*27;
 blocks.push({height:coverH,draw:(c,y)=>{
   box(c,margin,y,inner,coverH-16,20,palette.forest);
   text(c,'Grand total',L,y+22,23,600,'#deebda');
   text(c,money(m.total),L,y+51,54,800,'#ffffff');
   const aY=y+124;
   text(c,'Receipt subtotal',L,aY,22,500,'#deebda');text(c,money(m.subtotal),R,aY,24,650,'#ffffff','right');
   text(c,m.adjustments>=0?'Tax / tip / adjustments':'Discount / adjustments',L,aY+34,22,500,'#deebda');text(c,money(m.adjustments),R,aY+34,24,650,'#ffffff','right');
   payerLines.forEach((s,i)=>text(c,s,L,y+201+i*27,21,600,'#deebda'));
 }});
 // A compact payment overview goes first; friends need not scroll to find what to send.
 blocks.push({height:59,draw:(c,y)=>text(c,'Payment summary',margin,y+12,29,750,palette.forest)});
 for(const row of m.rows){
   const labelLines=wrapped(ctx0,row.person.name,inner-235,26,700);
   const isPayer=m.payer?.id===row.person.id;
   const label=isPayer?'Own responsibility':row.due===0?'No payment due':m.payer?'Send to '+m.payer.name:'Amount owed';
   const noteLines=wrapped(ctx0,label,inner-235,20,500);
   const h=30+labelLines.length*32+noteLines.length*26;
   blocks.push({height:h+9,draw:(c,y)=>{
     box(c,margin,y,inner,h,13,palette.card,palette.line);
     labelLines.forEach((s,i)=>text(c,s,L,y+12+i*32,26,700));
     noteLines.forEach((s,i)=>text(c,s,L,y+12+labelLines.length*32+i*26,20,500,palette.muted));
     text(c,money(row.due),R,y+Math.max(17,(h-30)/2),30,750,palette.forest,'right');
   }});
 }
 if(m.payer)blocks.push({height:49,draw:(c,y)=>{text(c,'Total reimbursements',L,y+10,23,600,palette.muted);text(c,money(m.transferTotal!),R,y+10,24,750,palette.forest,'right');}});
 blocks.push({height:62,draw:(c,y)=>text(c,'Item & cost breakdown',margin,y+14,29,750,palette.forest)});
 function personCard(row:PersonRow,items:PersonRow['items'],continuation:boolean,last:boolean){
   const nameLines=wrapped(ctx0,row.person.name,inner-48,28,750);
   const details=items.map(i=>({item:i,lines:wrapped(ctx0,i.name,inner-48-180,23,600),note:i.count>1?'1 of '+i.count+' shares · '+money(i.full)+' item':''}));
   const prices=details.map(d=>({ ...d,h:12+d.lines.length*29+(d.note?26:0)}));
   const costRows=last?[
     {name:'Item subtotal',amount:row.subtotal},{name:'Tax / tip / rounding',amount:row.adjustment},
     {name:'Own share',amount:row.own,bold:true},
     ...(row.coveredBy?[{name:'Covered by '+row.coveredBy,amount:-row.own}]:[]),
     ...row.covers.map(i=>({name:'Covering '+i.name,amount:i.amount})),
   ].map(v=>({...v,lines:wrapped(ctx0,v.name,inner-48-185,22,'bold' in v&&v.bold?700:500)})): [];
   const contentH=nameLines.length*34+25+(continuation?27:0)+(prices.length?prices.reduce((a,v)=>a+v.h,0):38)+10;
   const bottomH=last?costRows.reduce((a,v)=>a+v.lines.length*28+8,0)+79:20;
   const h=contentH+bottomH+24;
   return {height:h+16,draw:(c:Ctx,y:number)=>{
    box(c,margin,y,inner,h,18,palette.card,palette.line);
    let p=y+19;nameLines.forEach(s=>{text(c,s,L,p,28,750,palette.forest);p+=34;});
    if(continuation){text(c,'Continued',L,p,19,500,palette.muted);p+=27;}
    p+=9;line(c,L,p,R-L);p+=13;
    if(!prices.length){text(c,'No items assigned',L,p,22,500,palette.muted);p+=38;}
    prices.forEach(d=>{
      d.lines.forEach((s,i)=>text(c,s,L,p+i*29,23,600));
      text(c,money(d.item.share),R,p,24,650,palette.ink,'right');
      p+=d.lines.length*29;
      if(d.note){text(c,d.note,L,p,20,400,palette.muted);p+=26;}
      p+=12;
    });
    if(last){
      line(c,L,p,R-L);p+=12;
      costRows.forEach(v=>{
        const bold='bold' in v&&v.bold;
        v.lines.forEach((s,i)=>text(c,s,L,p+i*28,22,bold?700:500,bold?palette.ink:palette.muted));
        text(c,money(v.amount),R,p,23,bold?750:600,palette.ink,'right');
        p+=v.lines.length*28+8;
      });
      box(c,L,p+3,R-L,57,11,palette.soft);
      text(c,m.payer?.id===row.person.id?'Final responsibility':row.due===0?'Amount to send':m.payer?'Amount to send':'Amount owed',L+13,p+19,23,700,palette.forest);
      text(c,money(row.due),R-13,p+16,29,800,palette.forest,'right');
    }
   }};
 }
 for(const row of m.rows){
   // Split very long lists into manageable chunks to keep exports readable.
   const parts:PersonRow['items'][]=[];
   for(let i=0;i<row.items.length;i+=12)parts.push(row.items.slice(i,i+12));
   if(!parts.length)parts.push([]);
   parts.forEach((items,i)=>blocks.push(personCard(row,items,i>0,i===parts.length-1)));
 }
 const footerLines=wrapped(ctx0,'Shared items are divided equally. Tax / tip / rounding includes proportional adjustments and any cent reconciliation.',inner,20,400);
 blocks.push({height:95+footerLines.length*26,draw:(c,y)=>{
   box(c,margin,y,inner,48,10,palette.soft);text(c,'✓ Balanced · all payments match receipt',L,y+13,22,700,palette.forest);
   footerLines.forEach((s,i)=>text(c,s,margin,y+63+i*26,20,400,palette.muted));
 }});
 const pages:Block[][]=[];let current:Block[]=[], height=headerH;
 for(const block of blocks){if(current.length&&height+block.height>3600){pages.push(current);current=[];height=headerH;}current.push(block);height+=block.height;}
 if(current.length)pages.push(current);
 return pages.map((page,i)=>{
   const h=headerH+page.reduce((s,b)=>s+b.height,0)+35;
   // Standard receipts render at 1080px; reduce scale only for exceptionally large cards.
   const scale=Math.min(1.5,Math.sqrt(12000000/(W*h)),6500/h);
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(W*scale);canvas.height=Math.ceil(h*scale);
   const c=canvas.getContext('2d');if(!c)throw new Error('Cannot render image.');
   c.scale(scale,scale);c.fillStyle=palette.paper;c.fillRect(0,0,W,h);
   drawHeader(c,i+1,pages.length);let y=headerH;
   page.forEach(b=>{b.draw(c,y);y+=b.height;});
   const result=canvas.toDataURL('image/png');
   if(!result.startsWith('data:image/png;base64,'))throw new Error('Image is too large to export.');
   return result;
 });
}
