import type * as CV from '@techstark/opencv-js';
export type Point={x:number;y:number};
export type Quad=[Point,Point,Point,Point];
type OpenCV=typeof CV;
export const fullQuad=():Quad=>[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
let cvPromise:Promise<OpenCV>|undefined;
export function loadVision():Promise<OpenCV>{
 if(cvPromise)return cvPromise;
 cvPromise=new Promise<OpenCV>((resolve,reject)=>{
  const win=window as Window&{cv?:OpenCV|Promise<OpenCV>};
  const timer=setTimeout(()=>reject(Error('Photo enhancement took too long.')),30000);
  const ready=async()=>{try{const cv=await win.cv;if(!cv?.Mat)throw Error('Photo enhancement unavailable');resolve(cv);}catch(e){reject(e);}finally{clearTimeout(timer);}};
  if(win.cv){void ready();return;}
  const script=document.createElement('script');script.src=new URL('ocr/opencv.js',document.baseURI).href;
  script.onload=()=>{void ready();};script.onerror=()=>{script.remove();clearTimeout(timer);reject(Error('Photo enhancement unavailable. Try again online.'));};document.head.append(script);
 }).catch(e=>{cvPromise=undefined;throw e;});
 return cvPromise;
}
const canvas=(w:number,h:number)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
export async function decodeReceipt(file:File):Promise<HTMLCanvasElement>{
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const scale=Math.min(1,3600/Math.max(image.naturalWidth,image.naturalHeight)),c=canvas(Math.max(1,Math.round(image.naturalWidth*scale)),Math.max(1,Math.round(image.naturalHeight*scale)));
  const ctx=c.getContext('2d')!;ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);return c;
 }finally{URL.revokeObjectURL(url);}
}
export function canvasBlob(c:HTMLCanvasElement):Promise<Blob>{return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not prepare photo')),'image/png'));}
export function rotatePhoto(input:HTMLCanvasElement):HTMLCanvasElement{
 const out=canvas(input.height,input.width),ctx=out.getContext('2d')!;
 ctx.translate(out.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(input,0,0);return out;
}
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
export function area(q:Quad){return Math.abs(q.reduce((s,p,i)=>s+p.x*q[(i+1)%4].y-p.y*q[(i+1)%4].x,0))/2;}
export function validQuad(q:Quad){return q.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)&&area(q)>.025&&q.every((p,i)=>cross(p,q[(i+1)%4],q[(i+2)%4])>.001);}
export function orderCorners(points:Point[]):Quad{
 const center={x:points.reduce((s,p)=>s+p.x,0)/4,y:points.reduce((s,p)=>s+p.y,0)/4};
 const sorted=[...points].sort((a,b)=>Math.atan2(a.y-center.y,a.x-center.x)-Math.atan2(b.y-center.y,b.x-center.x));
 const first=sorted.reduce((best,p,i)=>p.x+p.y<sorted[best].x+sorted[best].y?i:best,0);
 return [...sorted.slice(first),...sorted.slice(0,first)] as Quad;
}
export function rotatedQuad(q:Quad):Quad{return orderCorners(q.map(p=>({x:1-p.y,y:p.x})));}
export function detectEdges(cv:OpenCV,input:HTMLCanvasElement):Quad|null{
 const scale=Math.min(1,850/Math.max(input.width,input.height)),small=canvas(Math.max(1,Math.round(input.width*scale)),Math.max(1,Math.round(input.height*scale)));
 small.getContext('2d')!.drawImage(input,0,0,small.width,small.height);
 const src=cv.imread(small),gray=new cv.Mat(),blur=new cv.Mat(),edges=new cv.Mat(),binary=new cv.Mat(),hier=new cv.Mat(),kernel=cv.getStructuringElement(cv.MORPH_RECT,new cv.Size(5,5));
 let best:Quad|null=null,bestScore=0;
 try{
  cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);cv.GaussianBlur(gray,blur,new cv.Size(5,5),0);cv.Canny(blur,edges,35,110);
  cv.morphologyEx(edges,edges,cv.MORPH_CLOSE,kernel);
  cv.threshold(blur,binary,0,255,cv.THRESH_BINARY|cv.THRESH_OTSU);
  for(const image of [edges,binary]){
   const contours=new cv.MatVector();
   try{
    cv.findContours(image,contours,hier,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE);
    for(let i=0;i<contours.size();i++){
     const contour=contours.get(i),approx=new cv.Mat();
     try{
      const fraction=Math.abs(cv.contourArea(contour))/(small.width*small.height);
      if(fraction<.12||fraction>.96)continue;
      for(const epsilon of [.015,.025,.04]){
       cv.approxPolyDP(contour,approx,epsilon*cv.arcLength(contour,true),true);
       if(approx.rows!==4||!cv.isContourConvex(approx))continue;
       const pts=Array.from({length:4},(_,j)=>({x:approx.data32S[j*2]/small.width,y:approx.data32S[j*2+1]/small.height}));
       const q=orderCorners(pts);if(!validQuad(q))continue;
       const edgeCount=q.filter(p=>p.x<.015||p.x>.985||p.y<.015||p.y>.985).length;
       const score=area(q)*(edgeCount>=3?.45:1);
       if(score>bestScore){best=q;bestScore=score;}
       break;
      }
     }finally{contour.delete();approx.delete();}
    }
   }finally{contours.delete();}
  }
  return best;
 }finally{[src,gray,blur,edges,binary,hier,kernel].forEach(m=>m.delete());}
}
export function cropAndEnhance(cv:OpenCV,input:HTMLCanvasElement,q:Quad):HTMLCanvasElement[]{
 if(!validQuad(q))throw Error('Move the four corners into a valid rectangle.');
 const pts=q.map(p=>({x:p.x*(input.width-1),y:p.y*(input.height-1)}));
 const len=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
 let w=Math.max(len(pts[0],pts[1]),len(pts[2],pts[3])),h=Math.max(len(pts[0],pts[3]),len(pts[1],pts[2]));
 const scale=Math.min(3600/Math.max(w,h),Math.max(1,1500/w));w=Math.max(80,Math.round(w*scale));h=Math.max(80,Math.round(h*scale));
 const src=cv.imread(input),warped=new cv.Mat(),gray=new cv.Mat(),background=new cv.Mat(),normalized=new cv.Mat(),binary=new cv.Mat();
 const from=cv.matFromArray(4,1,cv.CV_32FC2,pts.flatMap(p=>[p.x,p.y])),to=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,w-1,0,w-1,h-1,0,h-1]);
 const transform=cv.getPerspectiveTransform(from,to);
 try{
  cv.warpPerspective(src,warped,transform,new cv.Size(w,h),cv.INTER_CUBIC,cv.BORDER_REPLICATE);
  cv.cvtColor(warped,gray,cv.COLOR_RGBA2GRAY);
  // Divide out broad lighting/shadow variations before increasing local contrast.
  const radius=Math.max(15,Math.min(101,Math.round(w/12)|1));
  cv.GaussianBlur(gray,background,new cv.Size(radius,radius),0);cv.divide(gray,background,normalized,240);
  cv.adaptiveThreshold(normalized,binary,255,cv.ADAPTIVE_THRESH_GAUSSIAN_C,cv.THRESH_BINARY,Math.max(15,Math.min(81,Math.round(w/20)|1)),12);
  // White margin helps Tesseract segment characters near a crop edge.
  return [normalized,binary,warped].map(mat=>{
   const raw=canvas(w,h);cv.imshow(raw,mat);const out=canvas(w+40,h+40),ctx=out.getContext('2d')!;
   ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(raw,20,20);raw.width=1;raw.height=1;return out;
  });
 }finally{[src,warped,gray,background,normalized,binary,from,to,transform].forEach(m=>m.delete());}
}
