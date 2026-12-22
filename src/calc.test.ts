import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculate,cents,type Receipt} from './calc.ts';
const make=(subtotal:string,total:string,prices:string[],owners:string[][]):Receipt=>({id:'r',restaurant:'T',date:'2026-12-22',subtotal,total,people:['a','b','c'].map(id=>({id,name:id})),items:prices.map((price,i)=>({id:String(i),name:'dish',price,owners:owners[i]})),paidBy:'a',covers:{}});
test('exact thirds and leftover cent',()=>{const x=calculate(make('10','11',['10'],[['a','b','c']]));assert.equal(x.balanced,true);assert.deepEqual(x.base,{a:367,b:367,c:366});assert.equal(x.sum,1100);});
test('reject unassigned and mismatch',()=>{assert.equal(calculate(make('10','11',['10'],[[]])).balanced,false);assert.equal(calculate(make('10','11',['9'],[['a']])).balanced,false);});
test('on behalf preserves grand total',()=>{const r=make('10','12',['4','6'],[['a','b'],['c']]);r.covers.b='a';const x=calculate(r);assert.deepEqual(x.due,{a:480,b:0,c:720});assert.equal(x.sum,1200);});
test('fractional shared items apply multiplier before rounding',()=>{const r=make('70','83.30',['12','18','20','20'],[['a','b','c'],['a'],['b'],['c']]);const x=calculate(r);assert.deepEqual(x.base,{a:2618,b:2856,c:2856});assert.equal(x.difference,0);});
test('decimal parsing',()=>{assert.equal(cents('10.01'),1001);assert.equal(cents('.5'),50);assert.equal(cents('1.001'),null);assert.equal(cents(''),null);assert.equal(cents('1e2'),null);});
test('randomized reconciliation',()=>{for(let i=1;i<150;i++){const subtotal=(i+123)/100;const total=(i*11+123)/100;const x=calculate(make(subtotal.toFixed(2),total.toFixed(2),[(i/100).toFixed(2),'1.23'],[['a','c'],['a','b','c']]));assert.ok(x.balanced);assert.equal(x.sum,Math.round(total*100));}});
import {receiptImageModel} from './receiptImage.ts';
test('image item subtotals, adjustments and final payments reconcile',()=>{
 for(let i=1;i<150;i++){
  const r=make(((i+123)/100).toFixed(2),((i*11+123)/100).toFixed(2),[(i/100).toFixed(2),'1.23'],[['a','c'],['a','b','c']]);
  r.covers.b='a';const m=receiptImageModel(r),c=calculate(r);
  assert.equal(m.rows.reduce((s,p)=>s+p.subtotal,0),c.subtotal);
  assert.equal(m.rows.reduce((s,p)=>s+p.adjustment,0),m.adjustments);
  assert.equal(m.rows.reduce((s,p)=>s+p.due,0),c.total);
  for(const p of m.rows){
   assert.equal(p.subtotal+p.adjustment,p.own);
   assert.equal(p.due,p.own-(p.coveredBy?p.own:0)+p.covers.reduce((s,v)=>s+v.amount,0));
  }
  assert.equal(m.transferTotal,c.total!-c.due.a);
 }
});
test('image blocks unbalanced receipts',()=>assert.throws(()=>receiptImageModel(make('10','12',['9'],[['a']]))));
