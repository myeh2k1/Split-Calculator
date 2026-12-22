import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyReceiptPng} from './clipboard.ts';
const sample='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA2sAAAAASUVORK5CYII=';
class MockItem {
 data:Record<string,Blob>;
 constructor(data:Record<string,Blob>){this.data=data;}
}
test('direct copy writes exactly one PNG in one clipboard write',async()=>{
 const calls:MockItem[][]=[];
 const clipboard={write(items:unknown[]){calls.push(items as MockItem[]);return Promise.resolve();}};
 await copyReceiptPng(sample,clipboard as Pick<Clipboard,'write'>,MockItem as unknown as typeof ClipboardItem);
 assert.equal(calls.length,1);
 assert.equal(calls[0].length,1);
 assert.deepEqual(Object.keys(calls[0][0].data),['image/png']);
 const blob=calls[0][0].data['image/png'];
 assert.equal(blob.type,'image/png');
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),Uint8Array.from(atob(sample.split(',')[1]),c=>c.charCodeAt(0)));
});
test('clipboard copy rejects non-PNG data without writing',async()=>{
 let count=0;const clipboard={write(){count++;return Promise.resolve();}};
 await assert.rejects(copyReceiptPng('data:image/jpeg;base64,abc',clipboard,MockItem as unknown as typeof ClipboardItem));
 assert.equal(count,0);
});
