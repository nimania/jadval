/* Offline clue factory: plan, stage and review; no automatic approvals or writes. */
'use strict';
const C=require('./engine-v2-core.js');
const crypto=require('node:crypto');
const normClue=s=>String(s??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/ـ/g,'').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[\s\u200c\u200d\p{P}]+/gu,'').trim();
const hash=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,24);
const idFor=(a,c)=>'clue-v2-'+hash(a+'\0'+normClue(c));
function plan(rows,report={},options={}){
 if(!Array.isArray(rows))throw Error('Bank must be an array');
 const limit=options.limit??100, multiplier=options.multiplier??8;
 if(!Number.isInteger(limit)||limit<1||limit>2000||!Number.isInteger(multiplier)||multiplier<1||multiplier>30)throw Error('Invalid plan limits');
 const raw=rows.map(x=>C.classifyRecord(x)), available=new Map(),approved=new Map(),bare=new Map(),pending=new Map();
 function add(map,r){if(!map.has(r.length))map.set(r.length,new Map());const group=map.get(r.length);if(!group.has(r.answer))group.set(r.answer,r);}
 for(const x of raw){
  if(x.status==='approved'||x.status==='candidate')add(available,x.record);
  if(x.status==='approved')add(approved,x.record);
  if(x.status==='candidate')add(pending,x.record);
  if(x.status==='lexicon-only')add(bare,x.record);
 }
 const demand=new Map();
 const note=(n,k)=>{if(Number.isInteger(n)&&n>=3&&n<=15&&Number.isInteger(k)&&k>0)demand.set(n,Math.max(demand.get(n)||0,k));};
 for(const item of report.reports??[])for(const d of item.deficits??[])note(d.length,d.required);
 for(const result of report.results??[])if(Array.isArray(result.mask)){
  const counts=new Map();for(const s of C.extractSlots(result.mask))counts.set(s.length,(counts.get(s.length)||0)+1);
  for(const [n,k] of counts)note(n,k);
 }
 // Editorial starting targets, not mathematical sufficiency guarantees.
 const bins=Array.from({length:13},(_,i)=>{
  const length=i+3,baseline=length<=5?200:length<=8?120:length<=12?60:25;
  const target=Math.max(baseline,(demand.get(length)||0)*multiplier);
  const a=available.get(length)?.size||0, ok=approved.get(length)?.size||0;
  return {length,target,observedDemand:demand.get(length)||0,available:a,approved:ok,
   missing:Math.max(0,target-a),approvalGap:Math.max(0,target-ok),
   rawWords:[...(bare.get(length)?.values()||[])].filter(x=>!available.get(length)?.has(x.answer)).length,
   pendingReview:[...(pending.get(length)?.values()||[])].filter(x=>!approved.get(length)?.has(x.answer)).length};
 });
 const order=bins.slice().sort((a,b)=>b.missing/b.target-a.missing/a.target||a.length-b.length);
 const queue=[],reviewQueue=[];
 // Round robin across shortage lengths to avoid monopolizing the batch.
 const groups=order.filter(b=>b.missing).map(b=>({b,items:[...(bare.get(b.length)?.values()||[])].filter(r=>!available.get(b.length)?.has(r.answer)).sort((a,b)=>a.answer.localeCompare(b.answer,'fa')).slice(0,b.missing),i:0}));
 while(queue.length<limit){let progress=false;for(const g of groups){
  if(queue.length>=limit)break;if(g.i>=g.items.length)continue;
  const r=g.items[g.i++];progress=true;
  queue.push({taskId:'task-'+hash(r.answer),answer:r.answer,displayAnswer:r.displayAnswer,length:r.length,sourceRecordId:r.id,
   sourceId:r.sourceId,sourceUrl:r.sourceUrl,category:r.category,priority:g.b.missing/g.b.target,status:'needs-clue'});
 }if(!progress)break;}
 for(const b of bins.slice().sort((a,b)=>b.approvalGap/b.target-a.approvalGap/a.target||a.length-b.length)){
  for(const r of pending.get(b.length)?.values()||[]){
   if(reviewQueue.length>=limit)break;
   if(approved.get(b.length)?.has(r.answer))continue;
   reviewQueue.push({id:r.id,answer:r.answer,clue:r.clue,length:r.length,reasons:C.reviewReasons(r),status:'needs-review'});
  }
 }
 return {version:1,policy:'draft-only',publishable:false,bins,queue,reviewQueue};
}
function stage(rows,proposals){
 if(!Array.isArray(rows)||!Array.isArray(proposals))throw Error('Expected arrays');
 const bank=new Map(),pairs=new Set(),clueOwners=new Map();
 const remember=(answer,clue)=>{const key=normClue(clue);if(!key)return;
  pairs.add(answer+'\0'+key);const owners=clueOwners.get(key)||new Set();owners.add(answer);clueOwners.set(key,owners);};
 for(const input of rows){const r=C.normalizeBankRecord(input);if(!r.answer)continue;
  if(!bank.has(r.answer))bank.set(r.answer,r);remember(r.answer,r.clue);}
 const staged=[],rejected=[];
 for(const p of proposals){
  const r=C.normalizeBankRecord(p), a=r.answer, key=normClue(r.clue), reasons=[];
  if(!C.isValidAnswer(a)||r.length<3||r.length>15)reasons.push('invalid-answer');
  if(key.length<3||r.clue.length>250)reasons.push('invalid-clue');
  if(key===normClue(a))reasons.push('answer-as-clue');
  if(!r.category||['unknown','دسته‌بندی‌نشده'].includes(r.category))reasons.push('missing-category');
  if(!C.difficulties.includes(r.difficulty))reasons.push('missing-difficulty');
  if(!/^https?:\/\/\S+$/i.test(r.sourceUrl)&&r.sourceCitation.length<14)reasons.push('missing-source');
  if(!C.approvedLicenses.includes(r.license))reasons.push('missing-license');
  if(String(p?.evidenceNote??'').trim().length<15)reasons.push('missing-evidence-note');
  if(pairs.has(a+'\0'+key))reasons.push('duplicate-pair');
  if([...clueOwners.get(key)||[]].some(x=>x!==a))reasons.push('ambiguous-shared-clue');
  if(reasons.length){rejected.push({answer:a,clue:r.clue,reasons});continue;}
  const existing=bank.get(a);
  staged.push({id:idFor(a,r.clue),answer:a,displayAnswer:r.displayAnswer,clue:r.clue,category:r.category,difficulty:r.difficulty,
   sourceId:r.sourceId,sourceUrl:r.sourceUrl,sourceCitation:r.sourceCitation,license:r.license,
   sourceRecordId:existing?.id||'',evidenceNote:String(p.evidenceNote).trim(),
   reviewed:false,evidenceVerified:false,reviewer:'',status:'pending-review',publishable:false});
  remember(a,r.clue);
 }
 return {version:1,policy:'draft-only',publishable:false,staged,rejected};
}
module.exports=Object.freeze({plan,stage,normClue});