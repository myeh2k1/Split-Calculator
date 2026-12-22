import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReceiptText} from './receiptScan.ts';
test('recognizes item line totals and excludes taxes, tip, card information',()=>{
 const r=parseReceiptText('Sage Cafe\n12/22/2026\n1 x Chicken bowl 12.00\n2 Fries 4.00 8.00\nSubtotal 20.00\nSales Tax 1.55\nTip 4.00\nGRAND TOTAL $25.55\nVISA 25.55');
 assert.equal(r.restaurant,'Sage Cafe');assert.equal(r.date,'2026-12-22');assert.equal(r.subtotal,'20.00');assert.equal(r.total,'25.55');
 assert.deepEqual(r.items,[{name:'Chicken bowl',price:'12.00'},{name:'Fries',price:'8.00'}]);assert.deepEqual(r.warnings,[]);
});
test('recognizes amounts on separate lines and flags mismatched subtotal',()=>{
 const r=parseReceiptText('Cafe\nPasta\n10.50\nSubtotal\n12.00\nTotal\n14.00');
 assert.deepEqual(r.items,[{name:'Pasta',price:'10.50'}]);assert.equal(r.subtotal,'12.00');assert.equal(r.total,'14.00');assert.ok(r.warnings.some(w=>w.includes('do not match')));
});
test('flags discounts and never fabricates missing totals',()=>{
 const r=parseReceiptText('Cafe\nCoffee 5.00\nDiscount -1.00');
 assert.equal(r.total,'');assert.equal(r.subtotal,'');assert.equal(r.items.length,1);assert.ok(r.warnings.some(w=>w.includes('Negative')));
});
