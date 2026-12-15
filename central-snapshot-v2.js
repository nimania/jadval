/* Private, versioned export of the existing bank; no network or writes here. */
(function(root,factory){
 const api=typeof module==='object'&&module.exports?factory(require('./engine-v2-core.js')):factory(root.JadvalEngineV2Core);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.JadvalCentralSnapshot=api;
})(typeof globalThis==='undefined'?self:globalThis,function(Core){
 'use strict';
 const SCHEMA='jadval-central-snapshot-v1';
 const fields=['id','answer','clue','letters','category','difficulty','reviewed','source','sourceUrl','sourceCitation','sourceId','license','evidenceVerified','reviewer','reviewedAt','displayAnswer','recordType','status','revision','generation'];
 const scalar=x=>x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x);
 function projectRow(row){
  if(!row||typeof row!=='object')throw Error('مدخل نامعتبر');
  const r={};
  for(const key of fields){const value=row[key]??row.legacy?.[key];if(value!==undefined&&scalar(value))r[key]=value;}
  // Keep the canonical engine aliases for older records without inventing evidence.
  const norm=Core.normalizeBankRecord(row);
  r.id=String(norm.id||'');r.answer=String(row.answer??norm.answer);r.clue=String(row.clue??norm.clue);
  for(const key of ['sourceUrl','sourceId','sourceCitation','license','reviewer','reviewedAt','displayAnswer','category','difficulty','recordType','status']){
   if(r[key]===undefined&&norm[key])r[key]=norm[key];
  }
  if(r.evidenceVerified===undefined)r.evidenceVerified=norm.evidenceVerified;
  if(r.reviewed===undefined)r.reviewed=norm.reviewed;
  r.topics=Core.topicsFor(row);
  return r;
 }
 function archiveFromDocs(docs,capturedAt){
  const items=[];let skipped=0;const ids=new Set();
  for(const doc of docs){
   try{
    if(!doc||typeof doc.id!=='string'||!doc.id||ids.has(doc.id))throw Error('invalid id');
    const raw=typeof doc.data==='function'?doc.data():doc;
    const puzzle=typeof raw.puzzleJson==='string'?JSON.parse(raw.puzzleJson):raw.puzzle;
    const grid=puzzle?.grid,n=grid?.length;
    if(!Number.isInteger(n)||n<2||n>30||grid.some(row=>!Array.isArray(row)||row.length!==n||row.some(v=>typeof v!=='string'||v!==''&&(!Core.isValidAnswer(v)||Core.answerLength(v)!==1))))throw Error('invalid grid');
    const mask=grid.map(row=>row.map(v=>v===''));
    if(mask.every(row=>row.every(Boolean)))throw Error('empty grid');
    items.push({id:doc.id,mask});ids.add(doc.id);
   }catch(_){skipped++;}
  }
  return {scope:'Firestore publishedPuzzles؛ شامل آرشیو چاپی خارج از این مجموعه نیست',capturedAt,status:skipped?'partial':'available',documentCount:docs.length,skipped,items};
 }
 function unavailableArchive(capturedAt){return {scope:'Firestore publishedPuzzles',capturedAt,status:'unavailable',documentCount:null,skipped:null,items:[]};}
 function checkArchive(a){
  if(!a||typeof a.scope!=='string'||!a.scope.trim()||!Number.isFinite(Date.parse(a.capturedAt))||!['available','partial','unavailable'].includes(a.status)||!Array.isArray(a.items))throw Error('مشخصات آرشیو معتبر نیست.');
  if(a.status==='unavailable'){
   if(a.items.length||a.documentCount!==null||a.skipped!==null)throw Error('آرشیو ناموجود نمی‌تواند مدخل داشته باشد.');
  }else if(!Number.isSafeInteger(a.documentCount)||!Number.isSafeInteger(a.skipped)||a.skipped<0||a.documentCount!==a.items.length+a.skipped||(a.status==='available')!==(a.skipped===0))throw Error('شمارش آرشیو معتبر نیست.');
  const ids=new Set();
  for(const item of a.items){if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)||!Array.isArray(item.mask)||item.mask.length<2||item.mask.length>30||item.mask.some(row=>!Array.isArray(row)||row.length!==item.mask.length||row.some(v=>typeof v!=='boolean'))||item.mask.every(row=>row.every(Boolean)))throw Error('الگوی آرشیو معتبر نیست.');ids.add(item.id);}
  return a;
 }
 function validate(payload,{allowFixture=false}={}){
  if(!payload||payload.schema!==SCHEMA||payload.project!=='jadval-studio'||!(payload.source==='firestore-admin-export'||allowFixture&&payload.source==='test-fixture')||
     !Number.isSafeInteger(payload.generation)||payload.generation<0||!Number.isFinite(Date.parse(payload.capturedAt))||
     !Array.isArray(payload.entries)||!payload.entries.length||payload.count!==payload.entries.length)throw Error('نسخه خصوصی بانک مرکزی معتبر نیست.');
  const ids=new Set();
  for(const row of payload.entries){
   if(!row||typeof row.id!=='string'||!row.id.trim()||ids.has(row.id)||typeof row.answer!=='string'||!row.answer.trim()||typeof row.clue!=='string'||!Array.isArray(row.topics)||row.topics.some(x=>typeof x!=='string'))throw Error('شناسه یا ساختار مدخل بانک معتبر نیست.');
   if(Object.keys(row).some(k=>k!=='topics'&&!fields.includes(k)||k!=='topics'&&!scalar(row[k])))throw Error('فیلد غیرمجاز در نسخه بانک.');
   ids.add(row.id);
  }
  checkArchive(payload.archive);
  return payload;
 }
 function build({generation,rows,capturedAt,archive,source='firestore-admin-export'}){
  if(!Array.isArray(rows))throw Error('مدخل‌های بانک موجود نیست.');
  const payload={schema:SCHEMA,project:'jadval-studio',source,generation,capturedAt,count:rows.length,entries:rows.map(projectRow),archive:archive||unavailableArchive(capturedAt)};
  return validate(payload,{allowFixture:source==='test-fixture'});
 }
 return Object.freeze({SCHEMA,build,validate,archiveFromDocs,unavailableArchive});
});