import {money,today} from './calc.ts';
import {lineLabel,type FriendBalance} from './balances.ts';
/** Generate one friend-only statement; no unrelated friends' balances. */
export function renderBalanceImage(b:FriendBalance):string{
 const canvas=document.createElement('canvas'),context=canvas.getContext('2d');if(!context)throw Error('Image rendering unavailable');const ctx=context;
 const W=720,pad=30,inner=W-pad*2,ink='#293c33',muted='#65746a',forest='#315644';
 const font=(n:number,bold=false)=>ctx.font=(bold?'bold ':'')+n+'px Arial, sans-serif';
 const wrap=(str:string,width:number,n:number,bold=false)=>{font(n,bold);const lines:string[]=[];let line='';for(const ch of Array.from(str)){if(line&&ctx.measureText(line+ch).width>width){lines.push(line.trim());line='';}line+=ch;}if(line||!lines.length)lines.push(line.trim());return lines;};
 const heading=wrap(b.person.name,inner,34,true), rows=b.lines.map(line=>({line,labels:wrap(line.description,inner-190,22,true),details:wrap(line.date+' · '+lineLabel(line)+(line.kind==='receipt'?' · '+(!line.remaining?'Paid / offset':money(Math.abs(line.remaining))+' remaining'):''),inner-190,17)}));
 const height=240+heading.length*40+rows.reduce((sum,r)=>sum+Math.max(63,r.labels.length*26+r.details.length*21+16),0)+70;
 const scale=Math.min(1.5,1920/height);canvas.width=Math.round(W*scale);canvas.height=Math.round(height*scale);ctx.scale(scale,scale);ctx.fillStyle='#f6f5ee';ctx.fillRect(0,0,W,height);
 function text(s:string,x:number,y:number,size:number,bold=false,color=ink,align:CanvasTextAlign='left'){font(size,bold);ctx.textBaseline='top';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y);}
 let y=25;text('Balance statement',pad,y,20,true,muted);y+=32;
 for(const l of heading){text(l,pad,y,34,true,forest);y+=40;}
 text('As of '+today(),pad,y,18,false,muted);y+=34;
 ctx.fillStyle=forest;ctx.fillRect(pad,y,inner,92);text(b.balance>0?'You owe me':b.balance<0?'I owe you':'Settled up',pad+18,y+12,21,true,'#e2ecdc');text(money(Math.abs(b.balance)),pad+18,y+40,39,true,'#ffffff');y+=108;
 text('Receipt shares + other transactions',pad,y,20,true,forest);y+=33;
 for(const r of rows){
  const h=Math.max(63,r.labels.length*26+r.details.length*21+16);ctx.fillStyle='#fffefa';ctx.fillRect(pad,y,inner,h-3);let yy=y+8;
  for(const l of r.labels){text(l,pad+10,yy,22,true);yy+=26;}
  for(const l of r.details){text(l,pad+10,yy,17,false,muted);yy+=21;}
  text((r.line.amount>0?'+':'−')+money(Math.abs(r.line.amount)),W-pad-10,y+10,23,true,r.line.amount>0?forest:'#975e36','right');y+=h;
 }
 text('Positive: you owe me. Negative: I owe you.',pad,y+12,18,false,muted);
 text('All receipt shares and recorded offsets included.',pad,y+35,18,false,muted);
 return canvas.toDataURL('image/png');
}
