/* Clue Intelligence: grounded, offline multi-style composition and review. */
'use strict';
const C=require('./engine-v2-core.js'), F=require('./clue-factory-v2.js');
const STYLES=Object.freeze(['definition','indirect','association','popular-culture','proverb','wordplay']);
const clean=x=>String(x??'').trim();
const key=x=>F.normClue(x);
function assess(p){
 const answer=C.normalizeAnswer(p.answer),clue=clean(p.clue),k=key(clue);
 const errors=[],warnings=[];
 if(!C.isValidAnswer(answer)||answer.length<3||answer.length>15)errors.push('invalid-answer');
 if(!STYLES.includes(p.style))errors.push('invalid-style');
 if(!C.difficulties.includes(p.difficulty))errors.push('invalid-difficulty');
 if(k.length<3||clue.length>180)errors.push('invalid-clue-length');
 // Conservative check, including joins across punctuation/spacing.
 // May flag accidental substrings, which an editor must resolve.
 if(answer&&k.includes(key(answer)))errors.push('answer-leak');
 if(p.style==='proverb'&&!clue.includes('…'))warnings.push('missing-blank-marker');
 if(p.style==='association')warnings.push('association-may-be-ambiguous');
 if(p.style==='indirect'||p.style==='popular-culture')warnings.push('verify-inference-and-uniqueness');
 if(clue.length>80)warnings.push('long-for-print');
 if(!p.evidenceNote||clean(p.evidenceNote).length<15)errors.push('missing-evidence-note');
 if(!clean(p.sourceUrl)&&!clean(p.sourceCitation))errors.push('missing-source');
 const score=Math.max(0,100-40*errors.length-10*warnings.length-Math.max(0,clue.length-55));
 return {score,errors,warnings,semanticVerified:false,requiresHumanReview:true};
}
function compose(cards){
 if(!Array.isArray(cards))throw Error('Cards must be an array');
 const proposals=[],skipped=[];
 for(const card of cards){
  const answer=C.normalizeAnswer(card.answer);
  if(!C.isValidAnswer(answer)||answer.length<3||answer.length>15){skipped.push({answer,reason:'invalid-answer'});continue;}
  // A card supplies evidence and actual cues. No invented facts or citations.
  const base={answer,displayAnswer:card.displayAnswer||card.answer,category:card.category,
   sourceId:card.sourceId,sourceUrl:card.sourceUrl,sourceCitation:card.sourceCitation,
   license:card.license,evidenceNote:card.evidenceNote};
  const add=(style,clue,difficulty)=>{if(clean(clue))proposals.push({...base,style,clue:clean(clue),difficulty,origin:'grounded-template'});};
  add('definition',card.definition,'easy');
  add('indirect',card.indirect,'medium');
  if(Array.isArray(card.associations)&&card.associations.filter(x=>clean(x)).length>=2)
   add('association',card.associations.map(clean).filter(Boolean).join('، '),'medium');
  add('popular-culture',card.culturalCue,'medium');
  if(clean(card.proverb)){
   const text=clean(card.proverb),pieces=text.split('{answer}');
   if(pieces.length===2)add('proverb',pieces.join('…'),'medium');
   else skipped.push({answer,reason:'proverb-needs-one-answer-placeholder'});
  }
  for(const w of Array.isArray(card.wordplay)?card.wordplay:[]){
   const from=C.normalizeAnswer(w.from);
   if(w.operation==='reverse'&&C.isValidAnswer(from)&&[...from].reverse().join('')===answer&&from!==answer)
    add('wordplay','«'+from+'» را وارونه بخوان','hard');
   else if(w.operation==='remove-first'&&C.isValidAnswer(from)&&[...from].slice(1).join('')===answer)
    // This operation necessarily exposes the entire answer as a substring.
    // Do not generate such a clue under the no-leak policy.
    skipped.push({answer,reason:'wordplay-would-leak-answer'});
   else skipped.push({answer,reason:'unsupported-or-invalid-wordplay'});
  }
 }
 return {proposals,skipped};
}
function grams(s){const a=[...key(s)],out=new Set();for(let i=0;i+2<a.length;i++)out.add(a.slice(i,i+3).join(''));return out;}
function similarity(a,b){const x=grams(a),y=grams(b);if(!x.size||!y.size)return key(a)===key(b)?1:0;let hit=0;for(const g of x)if(y.has(g))hit++;return hit/(x.size+y.size-hit);}
function rank(bank,proposals,options={}){
 if(!Array.isArray(bank)||!Array.isArray(proposals))throw Error('Expected arrays');
 const maxPerAnswer=options.maxPerAnswer??4;
 if(!Number.isInteger(maxPerAnswer)||maxPerAnswer<1||maxPerAnswer>6)throw Error('Invalid alternative count');
 const buckets=new Map(),rejected=[],ranked=[];
 for(const p of proposals){
  const a=assess(p),answer=C.normalizeAnswer(p.answer);
  if(a.errors.length){rejected.push({answer,clue:p.clue,style:p.style,reasons:a.errors});continue;}
  const item={...p,answer,assessment:a};
  if(!buckets.has(answer))buckets.set(answer,[]);
  buckets.get(answer).push(item);
 }
 const existing=new Map();
 for(const input of bank){
  const r=C.normalizeBankRecord(input);
  if(!existing.has(r.answer))existing.set(r.answer,[]);
  if(r.clue)existing.get(r.answer).push(r.clue);
 }
 for(const [answer,items] of buckets){
  const selected=[],styles=new Set();
  items.sort((a,b)=>b.assessment.score-a.assessment.score||a.clue.localeCompare(b.clue,'fa'));
  while(items.length&&selected.length<maxPerAnswer){
   const i=items.findIndex(p=>!styles.has(p.style));
   const p=items.splice(i<0?0:i,1)[0];
   if([...existing.get(answer)||[],...selected.map(x=>x.clue)].some(c=>similarity(c,p.clue)>=0.8)){
    rejected.push({answer,clue:p.clue,style:p.style,reasons:['near-duplicate']});continue;
   }
   selected.push(p);styles.add(p.style);
  }
  for(const p of items)rejected.push({answer,clue:p.clue,style:p.style,reasons:['alternative-limit']});
  ranked.push(...selected);
 }
 const staged=F.stage(bank,ranked);
 const metadata=new Map(ranked.map(p=>[p.answer+'\0'+key(p.clue),p]));
 return {version:1,policy:'draft-only',publishable:false,staged:staged.staged.map(r=>{
  const p=metadata.get(r.answer+'\0'+key(r.clue));
  return {...r,style:p.style,origin:p.origin||'external-proposal',qualityHeuristic:p.assessment.score,
   qualityWarnings:p.assessment.warnings,semanticVerified:false,requiresHumanReview:true};
 }),rejected:[...rejected,...staged.rejected]};
}
function prepare(plan,limit=20){
 if(!Array.isArray(plan?.queue)||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid queue or limit');
 // Local handoff only. The caller decides if any data may leave their machine.
 return {version:1,policy:'draft-only',styles:STYLES, tasks:plan.queue.slice(0,limit).map(q=>({taskId:q.taskId,answer:q.answer,category:q.category||'',sourceRecordId:q.sourceRecordId||''})),
 instructions:'برای هر پاسخ ۳ تا ۶ سرنخ کوتاه و مستقل در سبک‌های متنوع بنویس. جواب را در سرنخ نیاور. هر پیشنهاد باید answer, clue, style, category, difficulty, sourceUrl یا sourceCitation, license, evidenceNote داشته باشد. منبع و اطلاعات نساز؛ اگر شواهد کافی نیست پیشنهاد نده. متن سرنخ تألیفی باشد. خروجی JSON با آرایه proposals. همه پیشنهادها پیش‌نویس و نیازمند بررسی انسانی هستند.'};
}
module.exports=Object.freeze({STYLES,assess,compose,rank,prepare,similarity});
