import {useEffect,useRef,useState} from 'react';
import {Camera,ImagePlus,X,Plus,Trash2,ShieldCheck,CheckCircle2} from 'lucide-react';
import {parseReceiptText,type ScanResult} from './receiptScan';
import {cents,money} from './calc';
type Worker={setParameters(p:Record<string,string>):Promise<unknown>;recognize(image:Blob):Promise<{data:{text:string}}>;terminate():Promise<unknown>};
type OCR={createWorker(lang:string,oem:number,options:Record<string,unknown>):Promise<Worker>};
let loader:Promise<OCR>|undefined;
const asset=(name:string)=>new URL('ocr/'+name,document.baseURI).href;
function loadOCR(){
 const existing=(window as Window&{Tesseract?:OCR}).Tesseract;
 if(existing)return Promise.resolve(existing);
 if(!loader)loader=new Promise<OCR>((resolve,reject)=>{
  const script=document.createElement('script');script.src=asset('tesseract.min.js');
  script.onload=()=>{const api=(window as Window&{Tesseract?:OCR}).Tesseract;api?resolve(api):reject(Error('OCR engine unavailable'));};
  script.onerror=()=>{script.remove();reject(Error('Could not load OCR engine. Reopen the app online and try again.'));};document.head.append(script);
 }).catch(e=>{loader=undefined;throw e;});
 return loader;
}
async function prepare(file:File):Promise<Blob>{
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,3000/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Photo could not be opened');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Photo could not be processed')),'image/jpeg',.95));
 }finally{URL.revokeObjectURL(url);}
}
const blank=():ScanResult=>({restaurant:'',date:'',subtotal:'',total:'',items:[],warnings:[]});
export default function ReceiptScanModal({existing,onClose,onImport}:{existing:number;onClose:()=>void;onImport:(result:ScanResult,replace:boolean)=>void}){
 const [raw,setRaw]=useState(''),[result,setResult]=useState(blank),[photo,setPhoto]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[status,setStatus]=useState(''),[error,setError]=useState(''),[review,setReview]=useState(false),[replace,setReplace]=useState(false);
 const token=useRef(0),worker=useRef<Worker|null>(null),fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
 const stop=()=>{token.current++;const w=worker.current;worker.current=null;if(w)void w.terminate().catch(()=>{});};
 useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;stop();}},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo);},[photo]);
 async function scan(file?:File){
  if(!file)return;stop();const run=token.current;setBusy(true);setError('');setProgress(0);setStatus('Preparing photo…');setReview(false);setRaw('');setResult(blank());setPhoto('');
  let local:Worker|undefined;let timeout:ReturnType<typeof setTimeout>|undefined;
  try{
   const blob=await prepare(file);if(run!==token.current)return;setPhoto(URL.createObjectURL(blob));setStatus('Loading recognition engine…');
   const api=await loadOCR();if(run!==token.current)return;
   const task=api.createWorker('eng',1,{workerPath:asset('worker.min.js'),corePath:asset('tesseract-core-lstm.js'),langPath:asset(''),workerBlobURL:false,gzip:true,cacheMethod:'none',
    logger:(m:{status?:string;progress?:number})=>{if(run!==token.current)return;setStatus(m.status==='recognizing text'?'Reading receipt…':'Preparing recognition…');setProgress(m.status==='recognizing text'?Math.round((m.progress??0)*100):0);}});
   const deadline=new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Recognition timed out. Try a smaller, clearer photo.')),120000);});
   task.then(w=>{if(run!==token.current)void w.terminate().catch(()=>{});}).catch(()=>{});
   local=await Promise.race([task,deadline]);if(run!==token.current){void local.terminate().catch(()=>{});return;}worker.current=local;
   await local.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
   const output=await Promise.race([local.recognize(blob),deadline]);
   if(run!==token.current)return;
   setRaw(output.data.text);setResult(parseReceiptText(output.data.text));setReview(true);
  }catch(e){if(run===token.current){setError(e instanceof Error?e.message:'Could not read this photo. Try a clear JPEG or screenshot.');setReview(true);}}
  finally{if(timeout)clearTimeout(timeout);if(local){void local.terminate().catch(()=>{});if(worker.current===local)worker.current=null;}if(run===token.current){token.current++;setBusy(false);}}
 }
 const change=(p:Partial<ScanResult>)=>setResult(r=>({...r,...p}));
 const sum=result.items.reduce((s,i)=>s+(cents(i.price)??0),0);
 const valid=result.items.length>0&&result.items.every(i=>i.name.trim()&&cents(i.price)!==null)&&(!result.subtotal||cents(result.subtotal)!==null)&&(!result.total||cents(result.total)!==null);
 const close=()=>{stop();onClose();};
 return <div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Scan receipt" onClick={close}><div className="receipt-modal scan-modal" onClick={e=>e.stopPropagation()}>
 <header className="receipt-modal-header"><div><h2>Scan receipt</h2><p>Import items from a photo</p></div><button className="icon-btn" onClick={close} aria-label="Close scanner"><X size={23}/></button></header>
 <div className="scan-body">
 <div className="scan-upload"><button className="btn primary" disabled={busy} onClick={()=>cameraInput.current?.click()}><Camera size={18}/> Take photo</button><button className="btn secondary" disabled={busy} onClick={()=>fileInput.current?.click()}><ImagePlus size={18}/> Choose photo</button></div>
 <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={e=>{void scan(e.target.files?.[0]);e.target.value='';}}/>
 <input ref={fileInput} hidden type="file" accept="image/*" onChange={e=>{void scan(e.target.files?.[0]);e.target.value='';}}/>
 <p className="scan-private"><ShieldCheck size={16}/> Photo processed on this device. It isn't uploaded or saved.</p>
 {photo&&<details className="scan-photo"><summary>View original photo</summary><img src={photo} alt="Receipt photo"/></details>}
 {busy&&<div className="scan-status" role="status"><strong>{status} {progress>0?progress+'%':''}</strong><progress max={100} value={progress||undefined}/><small>Keep this screen open. The first scan may take a moment.</small></div>}
 {error&&<div className="warning" role="alert">{error} You can still enter or paste text below.</div>}
 {!busy&&!review&&<div className="scan-empty"><Camera size={32}/><p>Capture the entire receipt in good lighting, with the text in focus.</p><button className="link" onClick={()=>setReview(true)}>Enter receipt text instead</button></div>}
 {!busy&&review&&<>
 <h3>Review detected details</h3><p className="muted">Correct anything the scanner misread before importing. Blank fields keep your current values.</p>
 <div className="field-grid"><label>Restaurant<input value={result.restaurant} onChange={e=>change({restaurant:e.target.value})}/></label><label>Date<input type="date" value={result.date} onChange={e=>change({date:e.target.value})}/></label></div>
 <div className="field-grid"><label>Subtotal<div className="currency"><b>$</b><input inputMode="decimal" value={result.subtotal} onChange={e=>change({subtotal:e.target.value})}/></div></label><label>Grand total<div className="currency"><b>$</b><input inputMode="decimal" value={result.total} onChange={e=>change({total:e.target.value})}/></div></label></div>
 <h3>Items <small>({result.items.length})</small></h3>
 {result.items.map((item,i)=><div className="scan-item" key={i}><input aria-label={'Item '+(i+1)+' name'} value={item.name} placeholder="Item name" onChange={e=>change({items:result.items.map((x,j)=>j===i?{...x,name:e.target.value}:x)})}/><div className="currency"><b>$</b><input aria-label={'Item '+(i+1)+' price'} inputMode="decimal" value={item.price} placeholder="0.00" onChange={e=>change({items:result.items.map((x,j)=>j===i?{...x,price:e.target.value}:x)})}/></div><button className="icon-btn" aria-label={'Remove item '+(i+1)} onClick={()=>change({items:result.items.filter((_,j)=>j!==i)})}><Trash2 size={17}/></button></div>)}
 <button className="btn add-item" onClick={()=>change({items:[...result.items,{name:'',price:''}]})}><Plus size={18}/> Add item</button>
 <div className="scan-sum"><strong>Detected item subtotal</strong><strong>{money(sum)}</strong></div>
 {result.subtotal&&cents(result.subtotal)===sum?<p className="scan-match"><CheckCircle2 size={16}/> Item prices match detected subtotal</p>:result.subtotal&&<p className="warning">Item prices differ from the subtotal. Check the receipt before importing.</p>}
 {result.warnings.filter(w=>!w.startsWith('Detected item prices')).map(w=><p className="muted" key={w}>{w}</p>)}
 {existing>0&&<label>Existing receipt items<select value={replace?'replace':'append'} onChange={e=>setReplace(e.target.value==='replace')}><option value="append">Keep and add scanned items</option><option value="replace">Replace {existing} existing items</option></select></label>}
 <details className="scan-text"><summary>Recognized text / manual input</summary><textarea rows={6} value={raw} onChange={e=>setRaw(e.target.value)} placeholder="Paste receipt text here"/><button className="btn secondary block" onClick={()=>setResult(parseReceiptText(raw))}>Parse text again</button></details>
 </>}
 </div>
 <footer className="receipt-modal-footer"><button className="btn secondary" onClick={close}>Cancel</button><button className="btn primary" disabled={busy||!review||!valid} onClick={()=>{if(replace&&existing&&!confirm('Replace existing items and their assignments?'))return;onImport(result,replace);}}>Import {result.items.length||''} {result.items.length===1?'item':'items'}</button></footer>
 </div></div>;
}
