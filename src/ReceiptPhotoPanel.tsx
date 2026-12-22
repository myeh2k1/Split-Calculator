import {useEffect,useRef,useState} from 'react';
import {Camera,ImagePlus,Paperclip,Trash2,Eye,Download,X,ZoomIn,ZoomOut} from 'lucide-react';
import type {Receipt,ReceiptAttachment} from './calc';
import type {PhotoStore} from './receiptAttachments';
const sizeText=(n:number)=>n<1024*1024?Math.max(1,Math.round(n/1024))+' KB':(n/1024/1024).toFixed(1)+' MB';
export default function ReceiptAttachments({receipt,editable,busy,onAdd,onRemove,onView}:{receipt:Receipt;editable:boolean;busy:boolean;onAdd:(file:File)=>Promise<void>;onRemove:(id:string)=>void;onView:(m:ReceiptAttachment)=>void}){
 const file=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
 const list=receipt.attachments??[];
 if(!editable&&!list.length)return null;
 return <div className="attachment-section">
 <div className="attachment-heading"><Paperclip size={17}/><strong>Receipt photos</strong>{list.length>0&&<small>{list.length}</small>}</div>
 {list.map(m=><div className="attachment-row" key={m.id}><button className="attachment-open" onClick={()=>onView(m)}><span className="attachment-icon"><Eye size={17}/></span><span><strong>{m.name}</strong><small>{sizeText(m.size)} · View original</small></span></button>{editable&&<button className="icon-btn danger" disabled={busy} aria-label={'Remove '+m.name} onClick={()=>onRemove(m.id)}><Trash2 size={17}/></button>}</div>)}
 {editable&&<><div className="attachment-actions"><button className="btn secondary" disabled={busy} onClick={()=>file.current?.click()}><ImagePlus size={17}/> Attach photo</button><button className="btn secondary" disabled={busy} onClick={()=>camera.current?.click()}><Camera size={17}/> Camera</button></div><p className="muted attachment-hint">{busy?'Saving photo…':'Saved locally for reference. Does not change receipt items or totals.'}</p><input type="file" accept="image/*" hidden ref={file} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void onAdd(f)}}/><input type="file" accept="image/*" capture="environment" hidden ref={camera} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void onAdd(f)}}/></>}
 </div>;
}
export function AttachmentViewer({photo,db,onClose}:{photo:ReceiptAttachment;db:PhotoStore;onClose:()=>void}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[zoom,setZoom]=useState(false);
 useEffect(()=>{let active=true,objectUrl='';setUrl('');setError('');db.get(photo.id).then(blob=>{if(!active)return;if(!blob){setError('This photo is no longer available on this device. Restore it from a backup if you have one.');return;}objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}).catch(()=>{if(active)setError('Could not read the saved photo.');});const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{active=false;document.body.style.overflow=old;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[photo.id,db]);
 const download=()=>{if(!url)return;const a=document.createElement('a');a.href=url;a.download=photo.name;document.body.append(a);a.click();a.remove();};
 return <div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Original receipt photo" onClick={onClose}><div className="receipt-modal photo-modal" onClick={e=>e.stopPropagation()}><header className="receipt-modal-header"><div><h2>Original receipt</h2><p>{photo.name}</p></div><button className="icon-btn" onClick={onClose} aria-label="Close receipt photo"><X size={23}/></button></header><div className={'photo-preview-pane'+(zoom?' zoomed':'')}>{url?<img src={url} alt="Original receipt attachment" onError={()=>setError('This image format cannot be previewed in this browser. Download the original to view it.')}/>:!error?<p className="muted">Loading receipt photo…</p>:null}{error&&<p className="warning" role="alert">{error}</p>}</div><footer className="receipt-modal-footer"><button className="btn secondary" disabled={!url||!!error} onClick={()=>setZoom(v=>!v)}>{zoom?<ZoomOut size={18}/>:<ZoomIn size={18}/>} {zoom?'Fit photo':'Zoom in'}</button><button className="btn primary" onClick={download} disabled={!url}><Download size={18}/> Download</button></footer></div></div>
}
