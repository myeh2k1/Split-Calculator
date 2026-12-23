import {useEffect,useRef,useState} from 'react';
import {Camera,ImagePlus,X,Plus,Trash2,ShieldCheck,CheckCircle2,RotateCw,ScanLine,AlertTriangle} from 'lucide-react';
import {parseReceiptText,type ScanResult} from './receiptScan';
import {cents,money} from './calc';
import {loadVision,decodeReceipt,canvasBlob,detectEdges,cropAndEnhance,rotatePhoto,rotatedQuad,fullQuad,type Quad} from './receiptVision';
import {candidates,chooseCandidate,type OCRCandidate,type OCRData} from './ocrReview';
import ReceiptCrop from './ReceiptCrop';
type Worker={setParameters(p:Record<string,string>):Promise<unknown>;recognize(image:Blob,options?:Record<string,unknown>,output?:Record<string,boolean>):Promise<{data:OCRData}>;terminate():Promise<unknown>};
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
const blank=():ScanResult=>({restaurant:'',date:'',subtotal:'',total:'',items:[],warnings:[]});
export default function ReceiptScanModal({existing,onClose,onImport}:{existing:number;onClose:()=>void;onImport:(result:ScanResult,replace:boolean,original?:File)=>Promise<void>}){
 const [raw,setRaw]=useState(''),[result,setResult]=useState(blank),[photo,setPhoto]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[status,setStatus]=useState(''),[error,setError]=useState(''),[review,setReview]=useState(false),[replace,setReplace]=useState(false);
 const [cropMode,setCropMode]=useState(false),[quad,setQuad]=useState<Quad>(fullQuad),[enhanced,setEnhanced]=useState(''),[scanInfo,setScanInfo]=useState(''),[visionReady,setVisionReady]=useState(false);
 const [reviewPhoto,setReviewPhoto]=useState<'original'|'corrected'>('corrected'),[activeItem,setActiveItem]=useState<number|null>(null);
 const source=useRef<HTMLCanvasElement|null>(null),original=useRef<File|null>(null),saving=useRef(false);
 const token=useRef(0),worker=useRef<Worker|null>(null),fileInput=useRef<HTMLInputElement>(null),cameraInput=useRef<HTMLInputElement>(null);
 const stop=()=>{token.current++;const w=worker.current;worker.current=null;if(w)void w.terminate().catch(()=>{});};
 useEffect(()=>{const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;stop();}},[]);
 useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo);},[photo]);
 useEffect(()=>()=>{if(enhanced)URL.revokeObjectURL(enhanced);},[enhanced]);
 async function selectPhoto(file?:File){
  if(!file)return;stop();const run=token.current;setBusy(true);setStatus('Finding receipt edges…');setProgress(0);setError('');setReview(false);setCropMode(false);setEnhanced('');setScanInfo('');setPhoto('');setRaw('');setResult(blank());setActiveItem(null);setVisionReady(false);source.current=null;original.current=file;
  try{
   const image=await decodeReceipt(file);if(run!==token.current)return;source.current=image;setQuad(fullQuad());const blob=await canvasBlob(image);if(run!==token.current)return;setPhoto(URL.createObjectURL(blob));
   try{const cv=await loadVision();if(run!==token.current)return;setQuad(detectEdges(cv,image)??fullQuad());setVisionReady(true);}catch{if(run!==token.current)return;setScanInfo('Photo enhancement could not load. You can still scan the original image.');}
   if(run===token.current)setCropMode(true);
  }catch{if(run===token.current){setError('Could not open this photo. Try a JPEG or screenshot.');setReview(true);}}
  finally{if(run===token.current)setBusy(false);}
 }
 async function rotate(){
  if(!source.current)return;const run=token.current;const image=rotatePhoto(source.current);source.current=image;setQuad(rotatedQuad(quad));setBusy(true);setStatus('Rotating photo…');try{const blob=await canvasBlob(image);if(run===token.current)setPhoto(URL.createObjectURL(blob));}finally{if(run===token.current)setBusy(false);}
 }
 async function scan(){
  if(!source.current)return;
  stop();const run=token.current;setBusy(true);setCropMode(false);setError('');setProgress(0);setStatus('Correcting receipt photo…');setReview(false);setRaw('');setResult(blank());setEnhanced('');setScanInfo('');
  let local:Worker|undefined;let timeout:ReturnType<typeof setTimeout>|undefined;const all:OCRCandidate[]=[];
  try{
   let images=[source.current];
   if(visionReady)try{const cv=await loadVision();if(run!==token.current)return;images=cropAndEnhance(cv,source.current,quad);}catch{setScanInfo('Could not enhance this crop. Scanning the original image.');}
   const first=await canvasBlob(images[0]);if(run!==token.current)return;setEnhanced(URL.createObjectURL(first));setStatus('Loading recognition engine…');
   let step=0;const passes=images.length;
   const api=await loadOCR();if(run!==token.current)return;
   const task=api.createWorker('eng',1,{workerPath:asset('worker.min.js'),corePath:asset('tesseract-core-lstm.js'),langPath:asset(''),workerBlobURL:false,gzip:true,cacheMethod:'none',
    logger:(m:{status?:string;progress?:number})=>{if(run!==token.current)return;setStatus(m.status==='recognizing text'?'Reading receipt · pass '+(step+1)+' of '+passes:'Preparing recognition…');setProgress(m.status==='recognizing text'?Math.round((step+(m.progress??0))/passes*100):0);}});
   const deadline=new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('Recognition timed out. Try a smaller, clearer photo.')),180000);});
   task.then(w=>{if(run!==token.current)void w.terminate().catch(()=>{});}).catch(()=>{});
   local=await Promise.race([task,deadline]);if(run!==token.current){void local.terminate().catch(()=>{});return;}worker.current=local;
   const options={text:true,blocks:true};
   for(step=0;step<images.length;step++){
    if(run!==token.current)return;
    setStatus('Reading receipt · pass '+(step+1)+' of '+passes);
    await Promise.race([local.setParameters({tessedit_pageseg_mode:step===2?'11':'6',preserve_interword_spaces:'1'}),deadline]);
    const blob=step===0?first:await canvasBlob(images[step]);if(run!==token.current)return;
    const output=await Promise.race([local.recognize(blob,{},options),deadline]);
    all.push(...candidates(output.data,images.length===1?'Original':['Lighting corrected','High contrast','Color / sparse text'][step],images[step].width,images[step].height));
    // A matched high-confidence candidate after two independent image passes is sufficient.
    const best=chooseCandidate(all);
    if(step>=1&&best&&best.result.subtotal&&best.result.total&&best.result.items.length&&best.result.items.reduce((s,i)=>s+(cents(i.price)??0),0)===cents(best.result.subtotal)&&best.confidence>=87&&!best.result.items.some(i=>i.review))break;
   }
   if(run!==token.current)return;
   const best=chooseCandidate(all);
   if(best){setRaw(best.text);setResult(best.result);setActiveItem(best.result.items.length?0:null);setScanInfo('Selected '+best.label.toLowerCase()+' scan after comparing '+Math.min(step+1,images.length)+' image '+(images.length===1?'pass':'passes')+'. Verify all amounts against the photo.');}
   else{setResult(blank());setActiveItem(null);setScanInfo('No readable text was found. Adjust the crop or add items manually.');}
   setReview(true);
  }catch(e){if(run===token.current){const best=chooseCandidate(all);if(best){setRaw(best.text);setResult(best.result);setActiveItem(best.result.items.length?0:null);setScanInfo('A later OCR pass did not finish. Review these partial scan results carefully.');}else setError(e instanceof Error?e.message:'Could not read this photo. Try a clear JPEG or screenshot.');setReview(true);}}
  finally{if(timeout)clearTimeout(timeout);if(local){void local.terminate().catch(()=>{});if(worker.current===local)worker.current=null;}if(run===token.current){token.current++;setBusy(false);}}
 }
 const change=(p:Partial<ScanResult>)=>setResult(r=>({...r,...p}));
 const sum=result.items.reduce((s,i)=>s+(cents(i.price)??0),0);
 const valid=result.items.length>0&&result.items.every(i=>i.name.trim()&&cents(i.price)!==null)&&(!result.subtotal||cents(result.subtotal)!==null)&&(!result.total||cents(result.total)!==null);
 const close=()=>{if(saving.current)return;stop();onClose();};
 return <div className="receipt-overlay" role="dialog" aria-modal="true" aria-label="Scan receipt" onClick={close}><div className={'receipt-modal scan-modal'+(review?' scan-review-modal':'')} onClick={e=>e.stopPropagation()}>
 <header className="receipt-modal-header"><div><h2>Scan receipt</h2><p>Import items from a photo</p></div><button className="icon-btn" onClick={close} disabled={saving.current} aria-label="Close scanner"><X size={23}/></button></header>
 <div className="scan-body">
 <div className="scan-upload"><button className="btn primary" disabled={busy} onClick={()=>cameraInput.current?.click()}><Camera size={18}/> Take photo</button><button className="btn secondary" disabled={busy} onClick={()=>fileInput.current?.click()}><ImagePlus size={18}/> Choose photo</button></div>
 <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={e=>{void selectPhoto(e.target.files?.[0]);e.target.value='';}}/>
 <input ref={fileInput} hidden type="file" accept="image/*" onChange={e=>{void selectPhoto(e.target.files?.[0]);e.target.value='';}}/>
 <p className="scan-private"><ShieldCheck size={16}/> Photo processed on this device. The original is attached when you import.</p>
 {!busy&&cropMode&&photo&&<section className="crop-section"><h3>Frame the receipt</h3><p className="muted">{visionReady?'Drag each corner to the edges of the paper. Straighten with the rotate button if needed.':'Photo correction is unavailable. You can still rotate and scan.'}</p>
 {visionReady?<ReceiptCrop photo={photo} quad={quad} onChange={setQuad}/>:<img className="crop-fallback" src={photo} alt="Receipt photo"/>}
 <div className="crop-tools"><button className="btn secondary" onClick={()=>void rotate()}><RotateCw size={17}/> Rotate</button>{visionReady&&<button className="btn secondary" onClick={()=>setQuad(fullQuad())}>Full photo</button>}</div>
 <button className="btn primary block" onClick={()=>void scan()}><ScanLine size={18}/> {visionReady?'Enhance & scan':'Scan photo'}</button></section>}
 {photo&&!cropMode&&!review&&<details className="scan-photo"><summary>View original photo</summary><img src={photo} alt="Receipt photo"/></details>}
 {enhanced&&!cropMode&&!review&&<details className="scan-photo"><summary>View corrected photo</summary><img src={enhanced} alt="Corrected receipt photo"/></details>}
 {busy&&<div className="scan-status" role="status"><strong>{status} {progress>0?progress+'%':''}</strong><progress max={100} value={progress||undefined}/><small>Keep this screen open. The first scan may take a moment.</small></div>}
 {error&&<div className="warning" role="alert">{error} You can still enter or paste text below.</div>}
 {!busy&&!review&&!cropMode&&<div className="scan-empty"><Camera size={32}/><p>Capture the entire receipt in good lighting, with the text in focus.</p><button className="link" onClick={()=>setReview(true)}>Enter receipt text instead</button></div>}
 {!busy&&review&&<>
 <h3>Review detected details</h3>{scanInfo&&<p className="muted">{scanInfo}</p>}{photo&&<button className="btn secondary block" onClick={()=>{if(confirm("Adjust crop and discard the current scan edits?")){setReview(false);setCropMode(true);}}}><ScanLine size={17}/> Adjust crop & rescan</button>}<p className="muted">Correct anything the scanner misread before importing. Blank fields keep your current values.</p>
 <div className={'scan-review-layout'+(photo?'':' no-photo')}>
 {photo&&<aside className="scan-review-photo"><div className="scan-review-photo-head"><strong>Receipt photo</strong><div><button type="button" className={reviewPhoto==='original'?'selected':''} aria-pressed={reviewPhoto==='original'} onClick={()=>setReviewPhoto('original')}>Original</button>{enhanced&&<button type="button" className={reviewPhoto==='corrected'?'selected':''} aria-pressed={reviewPhoto==='corrected'} onClick={()=>setReviewPhoto('corrected')}>Corrected</button>}</div></div><div className="scan-review-image-scroll"><div className="scan-review-image"><img src={reviewPhoto==='corrected'&&enhanced?enhanced:photo} alt={reviewPhoto==='corrected'&&enhanced?'Corrected receipt crop':'Original receipt photo'}/>{reviewPhoto==='corrected'&&activeItem!==null&&result.items[activeItem]?.scanBox&&<svg className="scan-review-highlight" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><rect x={result.items[activeItem].scanBox!.x*1000} y={result.items[activeItem].scanBox!.y*1000} width={result.items[activeItem].scanBox!.width*1000} height={result.items[activeItem].scanBox!.height*1000}/></svg>}</div></div><small className="scan-highlight-hint">{activeItem!==null&&result.items[activeItem]?.scanBox?(reviewPhoto==='corrected'?`Highlighted item ${activeItem+1}`:'Switch to Corrected to see the highlight.'):'Select an item to highlight its receipt line.'}</small></aside>}
 <div className="scan-review-details">
 <div className="field-grid"><label>Restaurant<input value={result.restaurant} onChange={e=>change({restaurant:e.target.value})}/></label><label>Date<input type="date" value={result.date} onChange={e=>change({date:e.target.value})}/></label></div>
 <div className="field-grid"><label>Subtotal<div className="currency"><b>$</b><input inputMode="decimal" value={result.subtotal} onFocus={()=>{if(result.subtotal)change({subtotal:''})}} onChange={e=>change({subtotal:e.target.value})}/></div></label><label>Grand total<div className="currency"><b>$</b><input inputMode="decimal" value={result.total} onFocus={()=>{if(result.total)change({total:''})}} onChange={e=>change({total:e.target.value})}/></div></label></div>
 <h3>Items <small>({result.items.length})</small></h3>
 {result.items.map((item,i)=><div className={'scan-item'+(item.review||item.reviewName||item.reviewPrice?' needs-review':'')+(activeItem===i?' active':'')} key={i}>
  <div className="scan-item-field"><input aria-label={'Item '+(i+1)+' name'} value={item.name} placeholder="Item name" onFocus={()=>setActiveItem(i)} onChange={e=>change({items:result.items.map((x,j)=>j===i?{...x,name:e.target.value,reviewName:false,review:false}:x)})}/>{item.reviewName&&<small className="scan-review-note"><AlertTriangle size={13}/> Check name</small>}</div>
  <div className="scan-item-field"><div className="currency"><b>$</b><input aria-label={'Item '+(i+1)+' price'} inputMode="decimal" value={item.price} placeholder="0.00" onFocus={()=>{setActiveItem(i);if(item.price)change({items:result.items.map((x,j)=>j===i?{...x,price:'',reviewPrice:false,review:false}:x)})}} onChange={e=>change({items:result.items.map((x,j)=>j===i?{...x,price:e.target.value,reviewPrice:false,review:false}:x)})}/></div>{item.reviewPrice&&<small className="scan-review-note"><AlertTriangle size={13}/> Check price</small>}</div>
  <button className="icon-btn" aria-label={'Remove item '+(i+1)} onClick={()=>change({items:result.items.filter((_,j)=>j!==i)})}><Trash2 size={17}/></button>
 </div>)}
 <button className="btn add-item" onClick={()=>change({items:[...result.items,{name:'',price:''}]})}><Plus size={18}/> Add item</button>
 <div className="scan-sum"><strong>Detected item subtotal</strong><strong>{money(sum)}</strong></div>
 {result.subtotal&&cents(result.subtotal)===sum?<p className="scan-match"><CheckCircle2 size={16}/> Item prices match detected subtotal</p>:result.subtotal&&<p className="warning">Item prices differ from the subtotal. Check the receipt before importing.</p>}
 {result.warnings.filter(w=>!w.startsWith('Detected item prices')).map(w=><p className="muted" key={w}>{w}</p>)}
 {existing>0&&<label>Existing receipt items<select value={replace?'replace':'append'} onChange={e=>setReplace(e.target.value==='replace')}><option value="append">Keep and add scanned items</option><option value="replace">Replace {existing} existing items</option></select></label>}
 <details className="scan-text"><summary>Recognized text / manual input</summary><textarea rows={6} value={raw} onChange={e=>setRaw(e.target.value)} placeholder="Paste receipt text here"/><button className="btn secondary block" onClick={()=>setResult(parseReceiptText(raw))}>Parse text again</button></details>
 </div></div>
 </>}
 </div>
 <footer className="receipt-modal-footer"><button className="btn secondary" onClick={close} disabled={saving.current}>Cancel</button><button className="btn primary" disabled={busy||!review||!valid} onClick={async()=>{if(replace&&existing&&!confirm('Replace existing items and their assignments?'))return;if(saving.current)return;saving.current=true;setBusy(true);setStatus('Saving receipt photo and items…');setProgress(0);setError('');try{await onImport(result,replace,original.current??undefined);}catch(e){saving.current=false;setError(e instanceof Error?e.message:'Could not save this receipt.');setBusy(false);}}}>Import {result.items.length||''} {result.items.length===1?'item':'items'}</button></footer>
 </div></div>;
}
