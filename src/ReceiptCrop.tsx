import {useRef} from 'react';
import type {Point,Quad} from './receiptVision';
import {validQuad} from './receiptVision';
export default function ReceiptCrop({photo,quad,onChange}:{photo:string;quad:Quad;onChange:(q:Quad)=>void}){
 const surface=useRef<HTMLDivElement>(null);
 function move(index:number,p:Point){
  const next=quad.map((q,i)=>i===index?{x:Math.max(0,Math.min(1,p.x)),y:Math.max(0,Math.min(1,p.y))}:q) as Quad;
  if(validQuad(next))onChange(next);
 }
 return <div ref={surface} className="receipt-crop-surface">
  <img src={photo} alt="Receipt photo with adjustable crop corners" draggable={false}/>
  <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
   <path d={`M0 0H1000V1000H0Z M${quad.map(p=>`${p.x*1000} ${p.y*1000}`).join('L')}Z`} fillRule="evenodd" fill="rgba(24,38,29,.52)"/>
   <polygon points={quad.map(p=>`${p.x*1000},${p.y*1000}`).join(' ')} fill="none" stroke="#a7d6a1" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
  </svg>
  {quad.map((p,i)=><button type="button" key={i} className="crop-handle" style={{left:p.x*100+'%',top:p.y*100+'%'}} aria-label={['Top left','Top right','Bottom right','Bottom left'][i]+' crop corner; use arrow keys to move'}
   onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);}}
   onPointerMove={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)||!surface.current)return;const r=surface.current.getBoundingClientRect();move(i,{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height});}}
   onKeyDown={e=>{const delta=.015;const offset:Record<string,Point>={ArrowUp:{x:0,y:-delta},ArrowDown:{x:0,y:delta},ArrowLeft:{x:-delta,y:0},ArrowRight:{x:delta,y:0}};const o=offset[e.key];if(o){e.preventDefault();move(i,{x:p.x+o.x,y:p.y+o.y});}}}/>)}
 </div>;
}
