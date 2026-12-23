import {useState,useEffect,useLayoutEffect,useRef} from 'react';
import {ReceiptText,History,Users,Settings,Plus,Trash2,Check,ChevronDown,Share2,Copy,Wallet,Download,Upload,Smartphone,Info,X,Utensils,CheckCircle2,AlertCircle,ArrowUpRight,Pencil,Search,UserRound,RefreshCw,ShieldCheck,Camera,ArrowLeftRight,ArrowUp,ArrowDown,Eye,EyeOff,ListOrdered} from 'lucide-react';
import {calculate,cents,money,id,fresh,today,type Store,type Receipt,type Person,type Item,type ReceiptAttachment} from './calc';
import {renderReceiptImage} from './receiptImage';
import {autosaveDraft,startReceipt,resumeReceipt,deleteReceipt,setPaymentStatus,renameFriend} from './receiptHistory';
import {copyReceiptPng} from './clipboard';
import ReceiptViewer from './ReceiptViewer';
import ReceiptScanModal from './ReceiptScanModal';
import BalancePage from './BalancePage';
import {validLedger,saveBalanceEntry,removeBalanceEntry,migrateLegacyPayments,getBalances,receiptPayments,recordReceiptPayment,undoReceiptPayment,personalFriend} from './balances';
import {renderBalanceImage} from './balanceImage';
import {friendSections,pickerFriends,moveFriend,setOccasional} from './friendPreferences';
import {readSavedStore,writeSavedStore} from './storage';
import ReceiptAttachments,{AttachmentViewer} from './ReceiptPhotoPanel';
import {PhotoStore,validAttachments,photoMetadata,receiptById,updateAttachments,allAttachmentMetadata,createPhotoBackup,parsePhotoBackup,withoutAttachments} from './receiptAttachments';
import type {ScanResult} from './receiptScan';
const photoStore=new PhotoStore('split-calculator-photos-v1:'+new URL('.',document.baseURI).pathname);
const initial=():Store=>({friends:[{id:'me',name:'Me'}],groups:[],history:[],draft:fresh(),ledger:[],occasionalFriendIds:[]});
function ensureMe(s:Store):Store{return s.friends.some(p=>p.id==='me')?s:{...s,friends:[{id:'me',name:'Me'},...s.friends]};}
function load():Store{try{return migrateLegacyPayments(autosaveDraft(ensureMe(readSavedStore(localStorage,new URL('.',document.baseURI).pathname,validStore)??initial())));}catch{return initial();}}
function validStore(d:any):d is Store{
 const person=(p:any)=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.trim()&&p.id.length>0&&p.id!=='__proto__'&&p.id!=='constructor';
 const persons=(p:any)=>Array.isArray(p)&&p.every(person)&&new Set(p.map((x:any)=>x.id)).size===p.length;
 const strings=(a:any)=>Array.isArray(a)&&a.every(x=>typeof x==='string');
 const validShares=(i:any)=>i.shares===undefined||(i.shares&&typeof i.shares==='object'&&!Array.isArray(i.shares)&&Object.entries(i.shares).every(([pid,v])=>typeof pid==='string'&&Number.isInteger(v)&&Number(v)>=0&&Number(v)<=10000));
 const rec=(r:any)=>r&&['id','restaurant','date','subtotal','total','paidBy'].every(k=>typeof r[k]==='string')&&persons(r.people)&&Array.isArray(r.items)&&r.items.every((i:any)=>i&&['id','name','price'].every(k=>typeof i[k]==='string')&&strings(i.owners)&&validShares(i))&&r.covers&&typeof r.covers==='object'&&!Array.isArray(r.covers)&&Object.values(r.covers).every(v=>typeof v==='string')&&(r.settled===undefined||strings(r.settled))&&validAttachments(r.attachments);
 return !!(d&&validLedger(d.ledger)&&(d.occasionalFriendIds===undefined||strings(d.occasionalFriendIds))&&persons(d.friends)&&Array.isArray(d.groups)&&d.groups.every((g:any)=>g&&typeof g.id==='string'&&typeof g.name==='string'&&strings(g.members))&&Array.isArray(d.history)&&d.history.every(rec)&&rec(d.draft));
}
type Tab='split'|'history'|'balances'|'friends'|'settings';
const tabs=[{id:'split',label:'Split',icon:ReceiptText},{id:'history',label:'History',icon:History},{id:'balances',label:'Balances',icon:ArrowLeftRight},{id:'friends',label:'Friends & groups',icon:Users},{id:'settings',label:'Settings',icon:Settings}] as const;
const initials=(s:string)=>s.trim().split(/\s+/).map(p=>p[0]).slice(0,2).join('').toUpperCase();
const colors=['#dce8d6','#eddfca','#dce5eb','#e9d9e2','#e9e5c8','#d8e8e4'];
const avatar=(p:Person,i:number)=> <span className="avatar" style={{background:colors[i%colors.length]}}>{initials(p.name)}</span>;
const evenlyWeighted=(owners:string[])=>{const base=Math.floor(10000/owners.length),remainder=10000-base*owners.length;return Object.fromEntries(owners.map((pid,index)=>[pid,base+(index===owners.length-1?remainder:0)]));};
const sharePercent=(value:number)=>String(value/100);
function SharePercentInput({value,onChange,label}:{value:number;onChange:(value:number)=>void;label:string}){
 const [text,setText]=useState(sharePercent(value));
 useEffect(()=>setText(sharePercent(value)),[value]);
 return <input aria-label={label} inputMode="decimal" value={text} onChange={e=>{const next=e.target.value;setText(next);if(/^\d{1,3}(?:\.\d{0,2})?$/.test(next)&&!next.endsWith('.')&&Number(next)<=100)onChange(Math.round(Number(next)*100));}} onBlur={()=>{if(!text||!/^\d{1,3}(?:\.\d{0,2})?$/.test(text)||Number(text)>100){setText(sharePercent(value));return;}onChange(Math.round(Number(text)*100));setText(sharePercent(Math.round(Number(text)*100)));}}/>;
}
const newItem=():Item=>({id:id(),name:'',price:'',owners:[]});
export default function App(){
 const [store,setStore]=useState<Store>(load),[tab,setTab]=useState<Tab>('split'),[toast,setToast]=useState(''),[storageError,setStorageError]=useState(false),[addName,setAddName]=useState(''),[friendName,setFriendName]=useState(''),[groupName,setGroupName]=useState(''),[groupMembers,setGroupMembers]=useState<string[]>([]),[groupEdit,setGroupEdit]=useState(''),[search,setSearch]=useState(''),[showCover,setShowCover]=useState(false),[showPeople,setShowPeople]=useState(true);
 const [reordering,setReordering]=useState(false),[showOccasional,setShowOccasional]=useState(false);
 const [scanOpen,setScanOpen]=useState(false);
 const [photoPreview,setPhotoPreview]=useState<ReceiptAttachment|null>(null),[photoBusy,setPhotoBusy]=useState(false);
 const ioLock=useRef(false),storeRef=useRef(store);storeRef.current=store;
 const [preview,setPreview]=useState<string|null>(null),[previewKind,setPreviewKind]=useState<'receipt'|'balance'>('receipt');
 const [balanceFriend,setBalanceFriend]=useState(''),[balanceReset,setBalanceReset]=useState(0);
 const [viewingId,setViewingId]=useState<string|null>(null);
 const [friendEdit,setFriendEdit]=useState(''),[friendEditName,setFriendEditName]=useState('');
 const [copyingImage,setCopyingImage]=useState(false);
 const copyLock=useRef(false);
 const imported=useRef<HTMLInputElement>(null),r=store.draft,c=calculate(r);
 const balances=getBalances(store),friendLists=friendSections(store),available=pickerFriends(store,r.people,addName);
 useEffect(()=>{if(!preview)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';const dismiss=(e:KeyboardEvent)=>{if(e.key==='Escape')setPreview(null)};window.addEventListener('keydown',dismiss);return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',dismiss)}},[preview]);
 useLayoutEffect(()=>{try{writeSavedStore(localStorage,new URL('.',document.baseURI).pathname,store,validStore);setStorageError(false);}catch{setStorageError(true)}},[store]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3000);return()=>clearTimeout(t)},[toast]);
 const go=(t:Tab)=>{setViewingId(null);setBalanceFriend('');setReordering(false);setTab(t);window.scrollTo({top:0,behavior:'instant'});};
 const navigate=(t:Tab)=>{if(t==='balances'&&tab==='balances'){setBalanceFriend('');setBalanceReset(v=>v+1);window.scrollTo({top:0,behavior:'instant'});}else go(t);};
 const viewing=tab==='history'?store.history.find(h=>h.id===viewingId):undefined;
 const patch=(p:Partial<Receipt>)=>setStore(s=>autosaveDraft(s,{...s.draft,...p}));
 const updateItem=(itemId:string,p:Partial<Item>)=>patch({items:r.items.map(i=>i.id===itemId?{...i,...p}:i)});
 const addPerson=(p:Person)=>{if(!r.people.some(x=>x.id===p.id))patch({people:[...r.people,p]});};
 const removePerson=(pid:string)=>{patch({people:r.people.filter(p=>p.id!==pid),items:r.items.map(i=>i.owners.includes(pid)?({...i,owners:i.owners.filter(x=>x!==pid),shares:undefined}):i),paidBy:r.paidBy===pid?'':r.paidBy,covers:Object.fromEntries(Object.entries(r.covers).filter(([a,b])=>a!==pid&&b!==pid))});};
 const addNewPerson=()=>{const name=addName.trim();if(!name)return;const existing=store.friends.find(p=>p.name.toLowerCase()===name.toLowerCase());if(existing){addPerson(existing);}else{const p={id:id(),name};setStore(s=>autosaveDraft({...s,friends:[...s.friends,p]},{...s.draft,people:[...s.draft.people,p]}));}setAddName('')};
 const addGroup=(ids:string[])=>{const members=[...friendLists.regular,...friendLists.occasional].filter(p=>ids.includes(p.id)&&!r.people.some(x=>x.id===p.id));patch({people:[...r.people,...members]});};
 const reset=()=>{setStore(startReceipt);setShowPeople(true);setShowCover(false);setShowOccasional(false);setAddName('');go('split');};
 const example=()=>{const people=[{id:'me',name:'Me'},{id:id(),name:'Kim'},{id:id(),name:'Hanry'},{id:id(),name:'Turtle'}];patch({restaurant:'Dinner with friends',date:today(),people,subtotal:'70.00',total:'83.30',paidBy:'me',covers:{},items:[{id:id(),name:'Garlic fries',price:'12.00',owners:people.map(p=>p.id)},{id:id(),name:'Chicken bowl',price:'18.00',owners:['me']},{id:id(),name:'Beef bowl',price:'20.00',owners:[people[1].id]},{id:id(),name:'Pasta',price:'20.00',owners:[people[2].id,people[3].id]}]});};
 const openPreview=(receipt:Receipt)=>{try{setPreviewKind('receipt');setPreview(renderReceiptImage(receipt,Object.fromEntries(Object.entries(receiptPayments(store,receipt,balances)).map(([pid,v])=>[pid,v.remaining]))))}catch(e){setToast(e instanceof Error?e.message:'Could not create receipt image')}};
 const copyImage=async(image:string)=>{
  if(copyLock.current)return;
  copyLock.current=true;setCopyingImage(true);
  try{await copyReceiptPng(image);setToast('Image copied. Paste it into Messages.')}
  catch{setToast('Could not copy image. Try Download PNG or press and hold the image.')}
  finally{copyLock.current=false;setCopyingImage(false);}
 };
 const downloadImage=(image:string)=>{
  const raw=atob(image.split(',')[1]);const file=new Blob([Uint8Array.from(raw,ch=>ch.charCodeAt(0))],{type:'image/png'});const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=previewKind==='balance'?'balance-statement.png':'receipt.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  setToast('Receipt image downloaded');
 };
 const shareImage=async(image:string)=>{try{
  const raw=atob(image.split(',')[1]);const file=new File([Uint8Array.from(raw,ch=>ch.charCodeAt(0))],previewKind==='balance'?'balance-statement.png':'receipt.png',{type:'image/png'});
  if(navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});return;}catch(e){if((e as Error).name==='AbortError')return;}
  }
  downloadImage(image);
 }catch{setToast('Could not share receipt image. Try Download PNG.')}};
 const commitPhotos=(next:Store)=>{
  storeRef.current=next;setStore(next);
  try{writeSavedStore(localStorage,new URL('.',document.baseURI).pathname,next,validStore);return true;}catch{setStorageError(true);return false;}
 };
 const lock=()=>{if(ioLock.current){setToast('Another photo or backup operation is in progress.');return false;}ioLock.current=true;setPhotoBusy(true);return true;};
 const unlock=()=>{ioLock.current=false;setPhotoBusy(false);};
 const storePhoto=async(file:File)=>{
  const m=photoMetadata(file);await photoStore.putMany([{id:m.id,blob:new Blob([file],{type:m.mime})}]);return m;
 };
 const attachPhoto=async(receiptId:string,file:File)=>{
  if(!lock())return;
  try{const m=await storePhoto(file),current=storeRef.current,receipt=receiptById(current,receiptId);
   if(!receipt){await photoStore.remove([m.id]);throw Error('This receipt is no longer open.');}
   const ok=commitPhotos(updateAttachments(current,receiptId,[...(receipt.attachments??[]),m]));setToast(ok?'Receipt photo saved':'Photo stored, but receipt autosave failed. Export a backup.');
  }catch(e){setToast(e instanceof Error?e.message:'Could not save photo.');}finally{unlock();}
 };
 const removePhoto=async(receiptId:string,photoId:string)=>{
  if(!confirm('Remove this photo? The receipt items, balances and totals will not change.')||!lock())return;
  try{const current=storeRef.current,receipt=receiptById(current,receiptId);if(!receipt)return;
   if(commitPhotos(updateAttachments(current,receiptId,(receipt.attachments??[]).filter(m=>m.id!==photoId)))){await photoStore.remove([photoId]);setToast('Photo removed');}
   else setToast('Could not persist receipt update; original photo retained.');
  }catch{setToast('Photo removal could not finish.');}finally{unlock();}
 };
 const importScan=async(receiptId:string,result:ScanResult,replace:boolean,original?:File)=>{
  if(!lock())throw Error('Another photo operation is in progress.');
  let m:ReceiptAttachment|undefined;
  try{
   if(original)try{m=await storePhoto(original);}catch(e){if(!confirm('Could not save the original receipt photo. Import the items without attaching it?'))throw e;}
   const current=storeRef.current,receipt=receiptById(current,receiptId);
   if(!receipt||current.draft.id!==receiptId){if(m)await photoStore.remove([m.id]);throw Error('This receipt is no longer open.');}
   const updated={...receipt,restaurant:result.restaurant.trim()||receipt.restaurant,date:result.date||receipt.date,subtotal:result.subtotal||receipt.subtotal,total:result.total||receipt.total,items:[...(replace?[]:receipt.items),...result.items.map(i=>({id:id(),name:i.name.trim(),price:i.price,owners:[]}))],attachments:[...(receipt.attachments??[]),...(m?[m]:[])]};
   const ok=commitPhotos(autosaveDraft(current,updated));setScanOpen(false);setToast(ok?(m?'Items and original photo saved. Assign them to friends.':'Receipt items imported. Assign them to friends.'):'Receipt autosave failed. Export a backup.');
  }finally{unlock();}
 };
 const deleteSavedReceipt=async(receiptId:string)=>{
  if(!confirm('Delete this receipt and its attached photos? Recorded payments remain in Balances as credits.')||!lock())return;
  try{const current=storeRef.current,receipt=receiptById(current,receiptId);if(!receipt)return;
   if(commitPhotos(deleteReceipt(current,receiptId))){await photoStore.remove((receipt.attachments??[]).map(m=>m.id));setToast('Receipt deleted');}else setToast('Could not persist deletion; original photos retained.');
  }catch{setToast('Receipt removed, but local photo cleanup failed.');}finally{unlock();}
 };
 const backup=async()=>{
  if(!lock())return;
  try{const snapshot=storeRef.current;let blob:Blob;
   try{blob=await createPhotoBackup(snapshot,photoStore);}catch(e){if(!confirm('Some photo files could not be read. Export receipt data without attachments instead?'))throw e;blob=await createPhotoBackup(withoutAttachments(snapshot),photoStore);}
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='split-calculator-backup-'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);setToast('Backup exported');
  }catch(e){setToast(e instanceof Error?e.message:'Could not export backup.');}finally{unlock();}
 };
 const restore=async(f?:File)=>{
  if(!f||!lock())return;
  try{
   const prepared=parsePhotoBackup(JSON.parse(await f.text()),validStore);
   if(!confirm('Replace all local receipts, friends, groups, balance transactions, receipt photos and the draft with this backup?'))return;
   const previous=allAttachmentMetadata(storeRef.current).map(m=>m.id);
   await photoStore.putMany(prepared.records);
   const next=migrateLegacyPayments(autosaveDraft(ensureMe(prepared.store)));
   if(commitPhotos(next)){await photoStore.remove(previous);setToast('Backup restored');}
   else setToast('Backup loaded, but autosave failed. Original photo files retained.');
  }catch(e){setToast(e instanceof Error?e.message:'Could not restore backup.');}
  finally{unlock();if(imported.current)imported.current.value='';}
 };
 const clearData=async()=>{
  if(!confirm('Permanently delete all local data and receipt photos? Export a backup first if you want to keep them.')||!lock())return;
  try{if(commitPhotos(initial())){await photoStore.clear();setToast('Local data and receipt photos cleared');}else setToast('Could not persist deletion; original photo files retained.');}catch{setToast('Receipt data cleared, but photo storage could not be cleared.');}finally{unlock();}
 };
 const addFriend=()=>{const name=friendName.trim();if(!name)return;if(store.friends.some(p=>p.name.toLowerCase()===name.toLowerCase())){setToast('That friend already exists');return;}setStore(s=>({...s,friends:[...s.friends,{id:id(),name}]}));setFriendName('')};
 const saveGroup=()=>{if(!groupName.trim()||!groupMembers.length)return;const g={id:groupEdit||id(),name:groupName.trim(),members:groupMembers};setStore(s=>({...s,groups:[...s.groups.filter(x=>x.id!==g.id),g]}));setGroupName('');setGroupMembers([]);setGroupEdit('');setToast('Group saved')};
 const title=tab==='split'?'Receipt':tab==='history'?(viewing?'Receipt details':'Receipt history'):tab==='balances'?'Balances':tab==='friends'?'Friends & groups':'Settings';
 return <div className="app">
 <aside className="sidebar"><div className="brand"><span className="brand-icon"><ReceiptText size={25}/></span><div><strong>Split Calculator</strong><small>Splitting receipts,<br/>not friendships.</small></div></div><nav>{tabs.map(t=><button key={t.id} className={tab===t.id?'nav active':'nav'} onClick={()=>navigate(t.id)}><t.icon size={20}/><span>{t.label}</span></button>)}</nav><div className="side-footer"><ShieldCheck size={19}/><div><strong>Private by design</strong><small>Data stays on this device.</small></div></div></aside>
 <main><header className="mobile-brand"><span className="brand-icon"><ReceiptText size={21}/></span><div><strong>Split Calculator</strong><small>Splitting receipts, not friendships.</small></div></header>
 <div className="page-head"><div><h1>{title}</h1><p>{tab==='split'?'Enter the bill, assign the food, and settle up.':tab==='history'?(viewing?'View the breakdown and track payments.':'Find and revisit your saved splits.'):tab==='balances'?'Track what you and your friends owe each other.':tab==='friends'?'Keep your regular dining crew ready to go.':'Manage your local data and backups.'}</p></div>{tab==='split'&&<button className="btn secondary" disabled={photoBusy} onClick={reset}><RefreshCw size={16}/> <span>New receipt</span></button>}</div>
 {storageError&&<div className="warning">Local storage is unavailable or full. Export your data before closing this app.</div>}
 {tab==='split'&&<div className="workspace"><div className="entry">
 <section className="panel"><div className="section-title"><div className="section-icon"><ReceiptText size={20}/></div><h2>Receipt details</h2>{!r.items.length&&<button className="link right" onClick={example}>Try example</button>}</div>
 <button className="btn secondary block scan-launch" disabled={photoBusy} onClick={()=>setScanOpen(true)}><Camera size={19}/> Scan receipt photo</button>
 <ReceiptAttachments receipt={r} editable busy={photoBusy} onAdd={f=>attachPhoto(r.id,f)} onRemove={pid=>void removePhoto(r.id,pid)} onView={setPhotoPreview}/>
 <div className="field-grid"><label>Restaurant<input value={r.restaurant} onChange={e=>patch({restaurant:e.target.value})} placeholder="e.g. Din Tai Fung"/></label><label>Date<input type="date" value={r.date} onChange={e=>patch({date:e.target.value})}/></label></div>
 <div className="field-grid totals"><label>Subtotal <span>before tax & tip</span><div className="currency"><b>$</b><input inputMode="decimal" value={r.subtotal} onChange={e=>patch({subtotal:e.target.value})} placeholder="0.00"/></div></label><label>Grand total <span>including tax & tip</span><div className="currency"><b>$</b><input inputMode="decimal" value={r.total} onChange={e=>patch({total:e.target.value})} placeholder="0.00"/></div></label></div>
 <div className="multiplier"><span><Info size={16}/> Tax & tip multiplier</span><strong>{c.multiplier===null?'—':c.multiplier.toFixed(4)+'×'}</strong></div></section>
 <section className="panel"><div className="section-title"><div className="section-icon"><Users size={20}/></div><h2>Who's eating?</h2><span className="count">{r.people.length}</span><button className="icon-btn right" aria-label="Toggle people" onClick={()=>setShowPeople(v=>!v)}><ChevronDown className={showPeople?'rot':''} size={20}/></button></div>
 <div className="people">{r.people.map((p,i)=><span className="person-chip" key={p.id}>{avatar(p,i)}{p.name}<button aria-label={'Remove '+p.name} onClick={()=>removePerson(p.id)}><X size={16}/></button></span>)}{!r.people.length&&<p className="muted">Select saved friends or add someone new.</p>}</div>
 {showPeople&&<>
 <form className="inline-form friend-picker-search" onSubmit={e=>{e.preventDefault();addNewPerson()}}><div className="search"><Search size={17}/><input value={addName} onChange={e=>setAddName(e.target.value)} placeholder="Find or add a person" aria-label="Find or add a person"/></div><button className="btn secondary" disabled={!addName.trim()}><Plus size={18}/> Add</button></form>
 <div className="chips">{available.regular.map(p=><button key={p.id} className="chip" onClick={()=>{addPerson(p);setAddName('')}}><Plus size={15}/>{p.name}</button>)}{store.groups.filter(g=>!addName.trim()||g.name.toLowerCase().includes(addName.trim().toLowerCase())).map(g=><button key={g.id} className="chip group" onClick={()=>{addGroup(g.members);setAddName('')}}><Users size={15}/>{g.name}</button>)}</div>
 {available.occasional.length>0&&<div className="occasional-picker">{addName.trim()?<p className="muted occasional-toggle">Other friends ({available.occasional.length})</p>:<button type="button" className="link occasional-toggle" aria-expanded={showOccasional} onClick={()=>setShowOccasional(v=>!v)}><ChevronDown size={16} className={showOccasional?'rot':''}/> Other friends ({available.occasional.length})</button>}{(showOccasional||addName.trim())&&<div className="chips">{available.occasional.map(p=><button key={p.id} className="chip" onClick={()=>{addPerson(p);setAddName('')}}><Plus size={15}/>{p.name}</button>)}</div>}</div>}
 </>}</section>
 <section className="panel item-panel"><div className="section-title"><div className="section-icon"><Utensils size={20}/></div><h2>Receipt items</h2><span className="count">{r.items.length}</span><span className="right item-total">{money(c.entered)}</span></div>
 {r.items.length===0&&<div className="empty"><Utensils size={30}/><strong>No items yet</strong><p>Add what everyone ordered, then tap the people who shared it.</p></div>}
 {r.items.map((item,index)=>{
  const selectedOwners=r.people.filter(p=>item.owners.includes(p.id)),shareTotal=Object.values(item.shares??{}).reduce((sum,value)=>sum+value,0);
  const customValid=!!item.shares&&selectedOwners.length>=2&&Object.keys(item.shares).length===selectedOwners.length&&Object.keys(item.shares).every(pid=>selectedOwners.some(p=>p.id===pid))&&Object.values(item.shares).every(value=>Number.isInteger(value)&&value>=0&&value<=10000)&&shareTotal===10000;
  const itemNote=!item.owners.length?'Not assigned':item.shares?`Custom split · ${sharePercent(shareTotal)}%${customValid?'':' · must total 100%'}`:item.owners.length>1?'Shared equally among '+item.owners.length:'Assigned to '+selectedOwners[0]?.name;
  return <article className="item" key={item.id}><div className="item-top"><span className="item-index">{index+1}</span><input aria-label="Item name" className="item-name" value={item.name} onChange={e=>updateItem(item.id,{name:e.target.value})} placeholder="Item name"/><div className="currency item-price"><b>$</b><input aria-label="Item price" inputMode="decimal" value={item.price} onChange={e=>updateItem(item.id,{price:e.target.value})} placeholder="0.00"/></div><button className="icon-btn danger" aria-label="Remove item" onClick={()=>patch({items:r.items.filter(i=>i.id!==item.id)})}><Trash2 size={18}/></button></div>
 <div className="assign-head"><span>Assign to</span><div className="item-actions">{selectedOwners.length>=2&&<button className="link" onClick={()=>updateItem(item.id,{shares:item.shares?undefined:evenlyWeighted(selectedOwners.map(p=>p.id))})}>{item.shares?'Split evenly':'Set percentages'}</button>}{r.people.length>1&&<button className="link" onClick={()=>updateItem(item.id,{owners:item.owners.length===r.people.length?[]:r.people.map(p=>p.id),shares:undefined})}>{item.owners.length===r.people.length?'Clear all':'Everyone'}</button>}</div></div>
 <div className="chips">{r.people.map((p,i)=><button key={p.id} aria-pressed={item.owners.includes(p.id)} className={'chip '+(item.owners.includes(p.id)?'selected':'')} onClick={()=>updateItem(item.id,{owners:item.owners.includes(p.id)?item.owners.filter(x=>x!==p.id):[...item.owners,p.id],shares:undefined})}>{item.owners.includes(p.id)?<Check size={16}/>:avatar(p,i)}{p.name}</button>)}{!r.people.length&&<span className="muted">Add people above to assign this item.</span>}</div>
 {item.shares&&<div className="share-editor"><p>Set each person's portion; the percentages must total 100%.</p><div className="share-fields">{selectedOwners.map(p=><label className="share-field" key={p.id}><span>{p.name}</span><div className="share-input"><SharePercentInput label={p.name+' share percentage'} value={item.shares?.[p.id]??0} onChange={value=>updateItem(item.id,{shares:{...item.shares,[p.id]:value}})}/><b>%</b></div></label>)}</div><small className={customValid?'':'warn'}>Total: {sharePercent(shareTotal)}%{customValid?'':' · adjust shares to equal 100%'}</small></div>}
 <small className={item.owners.length?'item-note':'item-note warn'}>{itemNote}</small></article>;
 })}
 <button className="btn add-item" onClick={()=>patch({items:[...r.items,newItem()]})}><Plus size={19}/> Add item</button>
 <div className="item-progress"><div><span>Itemized subtotal</span><strong>{money(c.entered)} / {c.subtotal===null?'—':money(c.subtotal)}</strong></div><div className="progress"><i style={{width:(c.subtotal?Math.min(100,c.entered/c.subtotal*100):0)+'%'}}/></div>{c.subtotal!==null&&c.entered!==c.subtotal&&<small>{money(Math.abs(c.subtotal-c.entered))} {c.entered<c.subtotal?'remaining':'over subtotal'}</small>}</div>
 </section></div>
 <div className="summary"><section className="panel breakdown"><div className="section-title"><div className="section-icon"><Wallet size={20}/></div><h2>Payment breakdown</h2></div><div className="grand"><span>Grand total</span><strong>{money(c.total??0)}</strong><small>{r.people.length} {r.people.length===1?'person':'people'} · {r.items.length} {r.items.length===1?'item':'items'}</small></div>
 <div className="payment-list">{r.people.length===0?<p className="muted">Add people to see their totals here.</p>:r.people.map((p,i)=><div className="payment-row" key={p.id}>{avatar(p,i)}<div><strong>{p.name}</strong><small>{r.covers[p.id]&&r.covers[p.id]!==p.id?'Covered by '+r.people.find(x=>x.id===r.covers[p.id])?.name:c.due[p.id]!==c.base[p.id]?'Own share '+money(c.base[p.id]):r.items.filter(x=>x.owners.includes(p.id)).length+' assigned item(s)'}</small></div><b>{money(c.due[p.id]??0)}</b></div>)}</div>
 {r.people.length>0&&<><label className="payer">Who paid the receipt?<select value={r.paidBy} onChange={e=>patch({paidBy:e.target.value})}><option value="">Not selected</option>{r.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="link cover-link" onClick={()=>setShowCover(v=>!v)}><Users size={17}/> Pay on behalf of someone <ChevronDown size={16} className={showCover?'rot':''}/></button>{showCover&&<div className="cover-fields"><p className="muted">Transfer a person's own share to the selected payer.</p>{r.people.map(p=><label key={p.id} className="cover-row">{p.name}<select value={r.covers[p.id]??p.id} onChange={e=>patch({covers:{...r.covers,[p.id]:e.target.value}})}>{r.people.map(q=><option value={q.id} key={q.id}>{q.id===p.id?'Self':q.name}</option>)}</select></label>)}</div>}</>}
 <div className="reconcile"><div><span>Calculated total</span><strong>{money(c.sum)}</strong></div><div><span>Difference</span><strong>{c.difference===null?'—':money(c.difference)}</strong></div></div>
 <div className={'status '+(c.balanced?'good':'pending')}>{c.balanced?<CheckCircle2 size={22}/>:<AlertCircle size={22}/>}<div><strong>{c.balanced?'Receipt balanced':'Receipt not balanced'}</strong><small>{c.balanced?'All payments match the grand total.':c.errors[0]}</small></div></div>
 {!c.balanced&&c.errors.length>1&&<ul className="validation">{c.errors.slice(1).map(e=><li key={e}>{e}</li>)}</ul>}
 <button className="btn primary block" disabled={!c.balanced} onClick={()=>openPreview(r)}><Share2 size={18}/> Share receipt</button><div className="autosave-note">{storageError?<AlertCircle size={15}/>:<CheckCircle2 size={15}/>} {storageError?"Not saved — storage unavailable":store.history.some(h=>h.id===r.id)?"Automatically saved":"Receipts save automatically as you edit"}</div>
 </section><div className="tip"><ShieldCheck size={18}/> <span>Amounts are reconciled to the cent. Your receipt data never leaves this device unless you share or export it.</span></div></div></div>}
 {tab==='balances'&&<BalancePage key={balanceReset} store={store} initialFriend={balanceFriend} onBackToAll={()=>setBalanceFriend('')} onSave={entry=>{setStore(s=>saveBalanceEntry(s,entry));setToast('Balance updated')}} onDelete={entryId=>{setStore(s=>removeBalanceEntry(s,entryId));setToast('Transaction removed')}} onReceipt={receiptId=>{setTab('history');setViewingId(receiptId);window.scrollTo({top:0,behavior:'instant'})}} onShare={balance=>{try{setPreviewKind('balance');setPreview(renderBalanceImage(balance))}catch{setToast('Could not create balance image')}}} onFriends={()=>go('friends')}/> }
 {tab==='history'&&viewing&&<ReceiptViewer receipt={viewing} attachments={<ReceiptAttachments receipt={viewing} editable={false} busy={photoBusy} onAdd={async()=>{}} onRemove={()=>{}} onView={setPhotoPreview}/>} onBack={()=>go('history')} onEdit={()=>{setStore(s=>resumeReceipt(s,viewing.id));go('split')}} onShare={()=>openPreview(viewing)} payments={receiptPayments(store,viewing,balances)} onBalance={friendId=>{setBalanceFriend(friendId);setTab('balances');setViewingId(null);window.scrollTo({top:0,behavior:'instant'})}} onPayment={(pid,paid)=>{
 const friend=personalFriend(viewing,pid),status=receiptPayments(store,viewing,balances)[pid];if(!status)return;
 if(friend){
  if(paid){if(!status.remaining||!confirm('Record '+money(status.remaining)+' as paid for this receipt?'))return;setStore(s=>recordReceiptPayment(s,viewing,pid));setToast('Payment recorded');}
  else if(status.linkedAmount&&confirm('Undo the '+money(status.linkedAmount)+' recorded directly for this receipt? Other balance transactions stay unchanged.')){setStore(s=>undoReceiptPayment(s,viewing,pid));setToast('Receipt payment undone');}
  else if(status.legacy&&!status.linkedAmount){setStore(s=>setPaymentStatus(s,viewing.id,pid,false));}
 }else setStore(s=>setPaymentStatus(s,viewing.id,pid,paid));
 }}/>}
 {tab==='history'&&!viewing&&<section className="panel wide"><div className="search"><Search size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search restaurant, date or person"/></div>{!store.history.length&&<div className="empty"><History size={36}/><strong>No saved receipts</strong><p>Receipts appear here automatically as you add details.</p><button className="btn primary" onClick={()=>go('split')}>Create a split</button></div>}{store.history.filter(h=>[h.restaurant,h.date,...h.people.map(p=>p.name)].join(' ').toLowerCase().includes(search.toLowerCase())).map(h=><div className="history-row" key={h.id}><div className="section-icon"><ReceiptText size={22}/></div><button className="history-open" onClick={()=>{setViewingId(h.id);window.scrollTo({top:0,behavior:'instant'})}}><strong>{h.restaurant||'Untitled receipt'}</strong><small>{h.date} · {h.people.length} people · {h.items.length} items{h.attachments?.length?' · '+h.attachments.length+' photo'+(h.attachments.length===1?'':'s'):''}</small><small className={calculate(h).balanced?'history-complete':'history-draft'}>{calculate(h).balanced?'Balanced':'Draft'}{r.id===h.id?' · Active':''}{calculate(h).balanced?(()=>{const n=Object.values(receiptPayments(store,h,balances)).filter(x=>x.remaining===0).length;return n?' · '+n+' paid':''})():''}</small></button><strong>{money(cents(h.total)??0)}</strong><button className="icon-btn" aria-label="Share saved receipt" disabled={!calculate(h).balanced} onClick={()=>openPreview(h)}><Share2 size={18}/></button><button className="icon-btn" aria-label="Delete saved receipt" disabled={photoBusy} onClick={()=>void deleteSavedReceipt(h.id)}><Trash2 size={18}/></button></div>)}</section>}
 {tab==='friends'&&<div className="workspace"><section className="panel"><div className="section-title"><div className="section-icon"><UserRound size={20}/></div><h2>Saved friends</h2></div><form className="inline-form" onSubmit={e=>{e.preventDefault();addFriend()}}><input value={friendName} onChange={e=>setFriendName(e.target.value)} placeholder="Friend's name"/><button className="btn primary" disabled={!friendName.trim()}><Plus size={17}/> Add</button></form><div className="friend-list-heading"><strong>Frequent friends <span>{friendLists.regular.length}</span></strong><button className="link" onClick={()=>{setReordering(v=>!v);setFriendEdit('')}}>{reordering?<Check size={16}/>:<ListOrdered size={18}/>} {reordering?'Done':'Reorder'}</button></div>
 {reordering&&<p className="muted friend-order-hint">Use the arrows to set the order shown when creating receipts.</p>}
 {(['regular','occasional'] as const).map(section=><div className="friend-section" key={section}>{section==='occasional'&&<div className="friend-list-heading occasional-heading"><strong>Occasional friends <span>{friendLists.occasional.length}</span></strong></div>}
 {section==='occasional'&&!friendLists.occasional.length&&<p className="muted friend-order-hint">Move infrequent friends here to keep the receipt picker short.</p>}
 {friendLists[section].map((p,i)=><div className="friend-management-row" key={p.id}><div className="friend-management-main">{avatar(p,i)}
 {friendEdit===p.id&&!reordering?<form className="friend-rename" onSubmit={e=>{e.preventDefault();if(!friendEditName.trim())return;if(store.friends.some(f=>f.id!==p.id&&f.name.toLowerCase()===friendEditName.trim().toLowerCase())){setToast('That name already exists');return;}setStore(s=>renameFriend(s,p.id,friendEditName));setFriendEdit('');setToast('Friend renamed')}}><input aria-label="Edit friend name" value={friendEditName} onChange={e=>setFriendEditName(e.target.value)} autoFocus/><button className="icon-btn" type="submit" aria-label="Save name"><Check size={19}/></button><button className="icon-btn" type="button" aria-label="Cancel edit" onClick={()=>setFriendEdit('')}><X size={18}/></button></form>:<strong>{p.name}</strong>}</div>
 {reordering?<div className="friend-management-actions"><button className="icon-btn" aria-label={'Move '+p.name+' up'} disabled={i===0} onClick={()=>setStore(s=>moveFriend(s,p.id,-1))}><ArrowUp size={20}/></button><button className="icon-btn" aria-label={'Move '+p.name+' down'} disabled={i===friendLists[section].length-1} onClick={()=>setStore(s=>moveFriend(s,p.id,1))}><ArrowDown size={20}/></button></div>:friendEdit!==p.id&&<div className="friend-management-actions">
 {p.id!=='me'&&<button className="link frequency-button" aria-label={section==='regular'?'Move '+p.name+' to occasional friends':'Move '+p.name+' to frequent friends'} onClick={()=>{setStore(s=>setOccasional(s,p.id,section==='regular'));setToast(section==='regular'?'Moved to occasional friends':'Moved to frequent friends')}}>{section==='regular'?<EyeOff size={16}/>:<Eye size={16}/>}<span>{section==='regular'?'Occasional':'Frequent'}</span></button>}
 <button className="icon-btn" aria-label={'Rename '+p.name} onClick={()=>{setFriendEdit(p.id);setFriendEditName(p.name)}}><Pencil size={17}/></button><button className="icon-btn" aria-label={'Delete '+p.name} disabled={p.id==='me'} onClick={()=>{if(confirm('Remove '+p.name+' from saved friends? Past receipts and balance history are preserved.'))setStore(s=>({...s,friends:s.friends.filter(x=>x.id!==p.id),occasionalFriendIds:(s.occasionalFriendIds??[]).filter(id=>id!==p.id),groups:s.groups.map(g=>({...g,members:g.members.filter(x=>x!==p.id)}))}))}}><Trash2 size={17}/></button></div>}</div>)}
 </div>)}</section><section className="panel"><div className="section-title"><div className="section-icon"><Users size={20}/></div><h2>Saved groups</h2></div>{store.groups.map(g=><div className="history-row" key={g.id}><div className="history-open"><strong>{g.name}</strong><small>{store.friends.filter(p=>g.members.includes(p.id)).map(p=>p.name).join(', ')||'No members'}</small></div><button className="link" aria-label={'Edit group '+g.name} onClick={()=>{setGroupEdit(g.id);setGroupName(g.name);setGroupMembers(g.members)}}><Pencil size={15}/> Edit</button><button className="icon-btn" aria-label="Delete group" onClick={()=>{if(confirm('Delete group?'))setStore(s=>({...s,groups:s.groups.filter(x=>x.id!==g.id)}))}}><Trash2 size={18}/></button></div>)}<label className="group-form">{groupEdit?'Edit group name and members':'Create group'}<input value={groupName} onChange={e=>setGroupName(e.target.value)} placeholder="e.g. Weekend crew"/></label><div className="chips">{store.friends.map(p=><button key={p.id} className={'chip '+(groupMembers.includes(p.id)?'selected':'')} aria-pressed={groupMembers.includes(p.id)} onClick={()=>setGroupMembers(v=>v.includes(p.id)?v.filter(x=>x!==p.id):[...v,p.id])}>{groupMembers.includes(p.id)&&<Check size={16}/>} {p.name}</button>)}</div><button className="btn primary block" disabled={!groupName.trim()||!groupMembers.length} onClick={saveGroup}>Save group</button>{groupEdit&&<button className="btn secondary block" onClick={()=>{setGroupEdit('');setGroupName('');setGroupMembers([])}}>Cancel edit</button>}</section></div>}
 {tab==='settings'&&<div className="settings-grid"><section className="panel"><div className="section-title"><div className="section-icon"><Smartphone size={21}/></div><h2>Install on iPhone</h2></div><ol className="instructions"><li>Open this calculator in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li><li>Enable Open as Web App if offered, then tap Add.</li></ol><p className="muted">Once the initial online load finishes and the offline cache is ready, you can use the calculator without internet. Export a backup before moving between browsers or devices.</p></section><section className="panel"><div className="section-title"><div className="section-icon"><ShieldCheck size={21}/></div><h2>Local data & backup</h2></div><p>Your receipts, original photos, balance transactions, draft, friends and groups are stored on this device. Export regularly, especially before changing phones, removing the home screen app, or clearing website data.</p><button className="btn secondary block" disabled={photoBusy} onClick={()=>void backup()}><Download size={18}/> Export backup</button><button className="btn secondary block" disabled={photoBusy} onClick={()=>imported.current?.click()}><Upload size={18}/> Import backup</button><input type="file" accept="application/json,.json" hidden ref={imported} onChange={e=>restore(e.target.files?.[0])}/><button className="btn delete block" disabled={photoBusy} onClick={()=>void clearData()}>Clear all local data</button></section></div>}
 </main><nav className="bottom-nav">{tabs.map(t=><button className={tab===t.id?'active':''} key={t.id} onClick={()=>navigate(t.id)}><t.icon size={22}/><span>{t.id==='friends'?'Friends':t.label}</span></button>)}</nav> {scanOpen&&<ReceiptScanModal existing={r.items.length} onClose={()=>setScanOpen(false)} onImport={(result,replace,original)=>importScan(r.id,result,replace,original)}/>}{photoPreview&&<AttachmentViewer photo={photoPreview} db={photoStore} onClose={()=>setPhotoPreview(null)}/>}{preview&&<div className="receipt-overlay" role="dialog" aria-modal="true" aria-label={previewKind==='balance'?'Balance image preview':'Receipt image preview'} onClick={()=>setPreview(null)}><div className="receipt-modal compact-receipt-modal" onClick={e=>e.stopPropagation()}><header className="receipt-modal-header"><div><h2>{previewKind==='balance'?'Share balance':'Share receipt'}</h2><p>{previewKind==='balance'?'One image · friend balance statement':'One image · itemized breakdown'}</p></div><button className="icon-btn" onClick={()=>setPreview(null)} aria-label="Close receipt preview"><X size={23}/></button></header><div className="compact-receipt-image"><img src={preview} alt={previewKind==='balance'?'Friend balance statement':'Itemized receipt and final payment breakdown'} /></div><footer className="receipt-modal-footer compact-receipt-footer"><button className="btn primary" onClick={()=>shareImage(preview)}><Share2 size={18}/> Share image</button><div className="receipt-secondary-actions"><button className="btn secondary" disabled={copyingImage} onClick={()=>copyImage(preview)}><Copy size={16}/>{copyingImage?'Copying…':'Copy image'}</button><button className="btn secondary" onClick={()=>downloadImage(preview)}><Download size={16}/> Download</button></div></footer></div></div>}{toast&&<div role="status"  className="toast"><CheckCircle2 size={19}/>{toast}</div>}</div>;
}
