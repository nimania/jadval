/* Jadval v2: offline multi-mask orchestration. Never publishes. */
(function(root,factory){
 const api=typeof module==='object'&&module.exports?
   factory(require('./engine-v2-core.js'),require('./classic-patterns.js'),require('./classic-solver-worker.js'),require('./crossword-experience-v2.js')):
   factory(root.JadvalEngineV2Core,root.JadvalClassic,root.JadvalWorkerEngine,root.JadvalCXE);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.JadvalV2Generator=api;
})(typeof globalThis==='undefined'?self:globalThis,function(Core,Patterns,Solver,CXE){
'use strict';
const SIZES=[7,15], MIN_DISTANCE=18;
const minDistance=n=>n===7?4:MIN_DISTANCE;
const matches=(r,topic)=>!!topic&&r.topics.includes(topic);
function transforms(mask){
 const n=mask.length, result=[];
 for(let flip=0;flip<2;flip++)for(let turn=0;turn<4;turn++){
  let bits='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
   let x=r,y=c;if(flip)y=n-1-y;
   for(let k=0;k<turn;k++) [x,y]=[y,n-1-x];
   bits+=mask[x][y]?'1':'0';
  }
  result.push(bits);
 }
 return result;
}
function fingerprint(mask){return transforms(mask).sort()[0];}
function distance(a,b){
 if(a.length!==b.length)throw Error('Different mask dimensions');
 const x=transforms(a)[0];
 return Math.min(...transforms(b).map(y=>Array.from(x).reduce((s,v,i)=>s+(v!==y[i]?1:0),0)));
}
function geometry(mask){
 if(!SIZES.includes(mask.length)||!Patterns.valid(mask,'strict'))return false;
 return mask.every(row=>row.some(v=>!v))&&
   mask[0].every((_,c)=>mask.some(row=>!row[c]));
}
function integer(v,fallback,min,max){
 if(v===undefined)return fallback;
 if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Invalid numeric option');
 return v;
}
function selectEntries(rows,opts){
 const pool=Core.buildCandidatePool(rows,{mode:opts.mode,minLength:3,maxLength:opts.size});
 const records=new Map();
 for(const input of rows){
  const item=Core.classifyRecord(input,{minLength:3,maxLength:opts.size});
  if(item.status!=='approved'&&!(opts.mode==='draft'&&item.status==='candidate'))continue;
  const r=item.record, arr=records.get(r.answer)||[];
  arr.push(r);records.set(r.answer,arr);
 }
 const priority=r=>Number(matches(r,opts.topic))*2+
   Number(!!opts.difficulty&&r.difficulty===opts.difficulty);
 const chosen=new Map();
 for(const item of pool.entries){
  const list=records.get(item.answer).slice().sort((a,b)=>priority(b)-priority(a)||
   a.clue.localeCompare(b.clue,'fa')||a.id.localeCompare(b.id));
  chosen.set(item.answer,list[0]);
 }
 return {pool,chosen,entries:[...chosen.values()].map(r=>({answer:r.answer,clue:r.clue,id:r.id,topical:matches(r,opts.topic)}))};
}
// Independent structural and exact bank-pair audit, NOT editorial approval.
function audit(mask,puzzle,records){
 const SIZE=mask.length,errors=[],used=new Set(),cluesUsed=new Set(),slots=[];
 if(!geometry(mask))errors.push('geometry');
 if(!puzzle||!Array.isArray(puzzle.grid)||puzzle.grid.length!==SIZE||
  puzzle.grid.some(row=>!Array.isArray(row)||row.length!==SIZE))
   return {passed:false,errors:['grid-shape'],slots:[]};
 for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++){
  const v=puzzle.grid[r][c];
  if(mask[r][c]?v!=='':typeof v!=='string'||Array.from(v).length!==1||
    !Core.isValidAnswer(v)||Core.normalizeAnswer(v)!==v)errors.push('cell:'+r+','+c);
 }
 const expected={horizontal:{},vertical:{}};
 for(const slot of Core.extractSlots(mask)){
  const dir=slot.direction==='across'?'horizontal':'vertical';
  const group=String(slot.group);
  expected[dir][group]=(expected[dir][group]||0)+1;
  const answer=slot.cells.map(([r,c])=>puzzle.grid[r][c]).join('');
  const clue=puzzle.clues?.[dir]?.[group]?.[slot.sequence-1];
  const rec=records.get(answer);
  if(!rec||clue!==rec.clue)errors.push('bank-pair:'+slot.id);
  if(used.has(answer))errors.push('duplicate-answer:'+slot.id);
  if(cluesUsed.has(clue))errors.push('duplicate-clue:'+slot.id);
  used.add(answer);cluesUsed.add(clue);
  slots.push({id:slot.id,direction:slot.direction,group:slot.group,sequence:slot.sequence,
   answer,clue,recordId:rec?.id||'',category:rec?.category||'',topics:rec?.topics||[],difficulty:rec?.difficulty||''});
 }
 for(const dir of ['horizontal','vertical']){
  const actual=puzzle.clues?.[dir]||{};
  for(const key of new Set([...Object.keys(expected[dir]),...Object.keys(actual)]))
   if(!Array.isArray(actual[key])||actual[key].length!==expected[dir][key])
    errors.push('clue-count:'+dir+':'+key);
 }
 return {passed:errors.length===0,errors,slots};
}
function generate(rows,options={}){
 if(!Array.isArray(rows))throw Error('Bank must be an array');
 const opts={mode:options.mode??'approved',topic:Core.normalizeTopic(options.topic),difficulty:options.difficulty??'',size:options.size??15};
 if(!SIZES.includes(opts.size))throw Error('Supported sizes: 7, 15');
 const SIZE=opts.size,quota=options.minTopicShare??0;
 if(typeof quota!=='number'||!Number.isFinite(quota)||quota<0||quota>1||quota>0&&!opts.topic)throw Error('Invalid topical share');
 if(!['approved','draft'].includes(opts.mode))throw Error('Invalid mode');
 if(opts.difficulty&&!Core.difficulties.includes(opts.difficulty))throw Error('Invalid difficulty');
 const experienceProfile=options.experienceProfile??null;
 if(experienceProfile!==null&&(!CXE||!Object.hasOwn(CXE.PROFILES,experienceProfile)))throw Error('Invalid or unavailable experience profile');
 const target=integer(options.count,5,1,25), seed=integer(options.seed,20261215,0,4294967295);
 const totalMs=integer(options.totalMs,30000,100,120000), perMaskMs=integer(options.perMaskMs,6000,50,30000);
 const maxMasks=integer(options.maxMasks,16,1,40);
 const limitNodes=integer(options.limitNodes,140000,1,2000000);
 const start=Date.now(),deadline=start+totalMs;
 const {pool,chosen,entries}=selectEntries(rows,opts);
 const reports=[],results=[],seen=new Set(),accepted=[];
 for(const raw of options.archiveMasks??[]){
  const mask=Core.normalizeMask(raw);if(mask.every(row=>row.every(Boolean)))throw Error('Invalid archive mask');
  if(mask.length===SIZE)accepted.push(mask);
 }
 const summary=()=>({status:results.length===target?'complete':results.length?'partial':'unsolved',
  requested:target,generated:results.length,mode:opts.mode,seed,topic:opts.topic,difficulty:opts.difficulty,size:SIZE,minTopicShare:quota,
  candidateAnswers:pool.uniqueAnswerCount,excludedRecords:pool.excluded.length,experienceProfile,elapsedMs:Date.now()-start,
  publishable:false,results,reports});
 if(!entries.length){reports.push({status:'empty-pool'});return summary();}
 const lengths=new Map();
 for(const e of entries)lengths.set(e.answer.length,(lengths.get(e.answer.length)||0)+1);
 let masks=options.masks;
 if(masks!==undefined&&!Array.isArray(masks))throw Error('Masks must be an array');
 // Pattern search is bounded by the legacy builder's iteration cap, not interruptible.
 if(!masks){
  masks=[];
  for(let i=0;i<Math.ceil(maxMasks/8)&&Date.now()<deadline;i++)
   masks.push(...Patterns.build(SIZE,(seed+i*7919)>>>0,Math.min(8,maxMasks-masks.length),entries,'strict'));
 }
 const ranked=[];
 for(const raw of masks.slice(0,maxMasks)){
  if(Date.now()>=deadline){reports.push({status:'budget-exhausted',phase:'preflight'});break;}
  let mask;try{mask=Core.normalizeMask(raw);}catch{reports.push({status:'invalid-mask'});continue;}
  if(mask.length!==SIZE||!geometry(mask)){reports.push({status:'invalid-geometry'});continue;}
  const key=fingerprint(mask);
  if(seen.has(key)){reports.push({status:'duplicate-mask',fingerprint:key});continue;}
  seen.add(key);
  if(accepted.some(a=>distance(a,mask)<minDistance(SIZE))){
   reports.push({status:'archive-similarity',fingerprint:key});continue;
  }
  const slots=Core.extractSlots(mask),demand=new Map();
  for(const s of slots)demand.set(s.length,(demand.get(s.length)||0)+1);
  const deficits=[...demand].filter(([n,k])=>(lengths.get(n)||0)<k)
   .map(([length,required])=>({length,required,available:lengths.get(length)||0}));
  if(deficits.length){reports.push({status:'length-capacity',fingerprint:key,deficits});continue;}
  const minTopical=Math.ceil(slots.length*quota);
  const capacity=[...demand].reduce((sum,[n,k])=>sum+Math.min(k,entries.filter(e=>e.topical&&e.answer.length===n).length),0);
  if(capacity<minTopical){reports.push({status:'topic-capacity',fingerprint:key,required:minTopical,available:capacity});continue;}
  const a=Solver.inspect(mask,entries);
  if(a.status!=='candidate'){reports.push({status:a.status,fingerprint:key,assessment:a});continue;}
  ranked.push({mask,key,assessment:a,minTopical});
 }
 ranked.sort((a,b)=>a.assessment.score-b.assessment.score||a.key.localeCompare(b.key));
 for(let i=0;i<ranked.length&&results.length<target;i++){
  const {mask,key,assessment,minTopical}=ranked[i];
  const remaining=deadline-Date.now();
  if(remaining<=0){reports.push({status:'budget-exhausted',phase:'solve'});break;}
  const nearest=accepted.length?Math.min(...accepted.map(a=>distance(a,mask))):null;
  if(nearest!==null&&nearest<minDistance(SIZE)){
   reports.push({status:'collection-similarity',fingerprint:key,nearest});continue;
  }
  const r=Solver.solve(mask,entries,{seed:(seed+i)>>>0,limitMs:Math.min(perMaskMs,remaining),limitNodes,minTopical});
  reports.push({status:r.status,fingerprint:key,bestDepth:r.bestDepth,slotCount:r.slotCount,
   nodes:r.nodes,arcChecks:r.arcChecks,elapsedMs:r.elapsedMs,assessment});
  if(r.status!=='solved')continue;
  const check=audit(mask,r.puzzle,chosen);
  if(!check.passed){reports.push({status:'audit-failed',fingerprint:key,errors:check.errors});continue;}
  const topical=check.slots.filter(s=>matches(s,opts.topic)).length;
  if(topical<minTopical){reports.push({status:'topic-quota-failed',fingerprint:key,required:minTopical,actual:topical});continue;}
  const difficulty=check.slots.filter(s=>opts.difficulty&&s.difficulty===opts.difficulty).length;
  accepted.push(mask);
  results.push({fingerprint:key,nearestMaskDistance:nearest,mask,
   puzzle:{...r.puzzle,meta:{...r.puzzle.meta,status:'draft',publishable:false,engine:'v2',bankMode:opts.mode}},
   audit:check,topicalMatches:topical,topicShare:topical/check.slots.length,difficultyMatches:difficulty,
   ...(experienceProfile?{experience:CXE.evaluate(mask,check,experienceProfile)}:{}),publishable:false});
 }
 results.sort((a,b)=>b.topicalMatches-a.topicalMatches||b.difficultyMatches-a.difficultyMatches||(experienceProfile?b.experience.score-a.experience.score:0));
 if(!masks.length)reports.push({status:'no-generated-masks'});
 return summary();
}
return Object.freeze({generate,audit,fingerprint,distance,MIN_DISTANCE});
});