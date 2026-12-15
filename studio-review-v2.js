/* Editorial review model: local draft metadata, never publication approval. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.JadvalReviewV2=api;})(typeof globalThis==='undefined'?self:globalThis,function(){
'use strict';
const CHECKS=Object.freeze([{id:'facts',label:'درستی پاسخ‌ها و سرنخ‌ها'},{id:'rights',label:'منابع و مجوز استفاده'},{id:'language',label:'فارسی روان و املای درست'},{id:'ambiguity',label:'رفع ابهام و تکرار'},{id:'difficulty',label:'تعادل دشواری و تجربه حل'},{id:'print',label:'خوانایی شبکه و نسخه چاپی'}].map(Object.freeze));
function normalize(input={}){
 const completed=CHECKS.filter(c=>input?.completed?.includes?.(c.id)&&Array.isArray(input.completed)).map(c=>c.id);
 return {completed,notes:String(input?.notes??'').slice(0,4000),reviewer:String(input?.reviewer??'').slice(0,120),status:completed.length===CHECKS.length?'checklist-complete':'pending',publishable:false};
}
function gridLabels(mask){
 const n=mask.length;if(!n||mask.some(row=>!Array.isArray(row)||row.length!==n||row.some(v=>typeof v!=='boolean')))throw Error('Invalid mask');
 return {rows:Array.from({length:n},(_,i)=>i+1),columns:Array.from({length:n},(_,i)=>n-i)};
}
return Object.freeze({CHECKS,normalize,gridLabels});
});