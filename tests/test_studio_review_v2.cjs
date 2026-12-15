const A=require('node:assert/strict'),R=require('../studio-review-v2.js');
A.equal(R.normalize().status,'pending');
const all=R.normalize({completed:R.CHECKS.map(x=>x.id),publishable:true,reviewer:'سردبیر'});
A.equal(all.status,'checklist-complete');A.equal(all.publishable,false);
A.deepEqual(R.normalize({completed:['facts','facts','fake']}).completed,['facts']);
A.deepEqual(R.gridLabels([[false,true],[true,false]]),{rows:[1,2],columns:[2,1]});
A.throws(()=>R.gridLabels([[false,1],[true,false]]));
console.log('Studio editorial model: draft gate, checklist, RTL axis labels passed.');