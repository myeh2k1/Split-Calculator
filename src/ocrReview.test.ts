import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fullQuad,orderCorners,rotatedQuad,validQuad} from './receiptVision.ts';
import {layoutWords,candidates,chooseCandidate,type OCRData,type OCRWord} from './ocrReview.ts';
const word=(text:string,x:number,y:number,confidence=95):OCRWord=>({text,confidence,bbox:{x0:x,x1:x+50,y0:y,y1:y+20}});
const fixture=(words:OCRWord[]):OCRData=>({text:'',confidence:90,blocks:[{paragraphs:[{lines:words.map(w=>({words:[w]}))}]}]});
test('orders, rotates and validates a four-corner crop',()=>{
 const q=fullQuad();assert.deepEqual(orderCorners([q[2],q[0],q[3],q[1]]),q);assert.deepEqual(rotatedQuad(q),q);
 assert.equal(validQuad([q[0],q[2],q[1],q[3]]),false);
});
test('groups independently detected item text and prices by vertical position',()=>{
 const data=fixture([word('SAGE CAFE',10,0),word('12.00',390,39,60),word('Chicken Bowl',12,40),word('8.00',390,82),word('Fries',12,80),word('Subtotal',10,120),word('20.00',390,121),word('Total',10,160),word('23.00',390,160)]);
 const layout=layoutWords(data);assert.match(layout.text,/Chicken Bowl 12.00/);assert.match(layout.text,/Fries 8.00/);
 const best=chooseCandidate(candidates(data,'layout'));assert.equal(best?.result.items.length,2);assert.equal(best?.result.items[0].review,true);assert.equal(best?.result.subtotal,'20.00');
});
test('matching detected subtotal ranks above higher confidence but incomplete receipt',()=>{
 const good=candidates({text:'Cafe\nAaa 12.00\nBbb 8.00\nSubtotal 20.00\nTotal 23.00',confidence:75},'good');
 const bad=candidates({text:'Cafe\nAaa 12.00\nSubtotal 20.00\nTotal 23.00',confidence:98},'bad');
 assert.equal(chooseCandidate([...bad,...good])?.label,'good');
});
test('marks conflicting prices on comparable passes',()=>{
 const a=candidates({text:'Cafe\nFries 8.00\nSubtotal 8.00\nTotal 9.00',confidence:91},'a');
 const b=candidates({text:'Cafe\nFries 6.00\nSubtotal 6.00\nTotal 9.00',confidence:90},'b');
 assert.equal(chooseCandidate([...a,...b])?.result.items[0].review,true);
});
