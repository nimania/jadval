/* CXE: structural solve-experience diagnostics, not a human performance predictor. */
(function(root,factory){
 const api=typeof module==='object'&&module.exports?factory(require('./engine-v2-core.js')):factory(root.JadvalEngineV2Core);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.JadvalCXE=api;
})(typeof globalThis==='undefined'?self:globalThis,function(C){
'use strict';
const PROFILES=Object.freeze({
 relaxed:Object.freeze({easy:.55,medium:.35,hard:.10}),
 balanced:Object.freeze({easy:.35,medium:.50,hard:.15}),
 challenge:Object.freeze({easy:.20,medium:.45,hard:.35})
});
const pct=(n,d)=>d?Math.round(n/d*100):0;
function evaluate(mask,audit,profile='balanced'){
 if(!Object.hasOwn(PROFILES,profile))throw Error('Unknown experience profile');
 if(audit?.passed!==true||!Array.isArray(audit.slots))throw Error('Successful structural audit required');
 const m=C.normalizeMask(mask),slots=C.extractSlots(m),n=m.length;
 if(!slots.length)throw Error('Empty network');
 const meta=new Map(audit.slots.map(s=>[s.id,s]));
 if(meta.size!==slots.length||audit.slots.length!==slots.length||slots.some(s=>!meta.has(s.id)))throw Error('Audit slot mismatch');
 const at=new Map(),edges=new Map(slots.map(s=>[s.id,new Set()]));
 for(const s of slots)for(const [r,c] of s.cells){
  const k=r+','+c,refs=at.get(k)||[];refs.push(s.id);at.set(k,refs);
 }
 if([...at.values()].some(x=>x.length!==2))throw Error('Every white cell must be crossed');
 for(const [a,b] of at.values()){edges.get(a).add(b);edges.get(b).add(a);}
 const labels=new Map(slots.map(s=>[s.id,['easy','medium','hard'].includes(meta.get(s.id).difficulty)?meta.get(s.id).difficulty:'unknown']));
 const counts={easy:0,medium:0,hard:0,unknown:0};
 for(const d of labels.values())counts[d]++;
 const anchors=slots.filter(s=>labels.get(s.id)==='easy');
 // Four quadrants, with anchors counted when any of their letters reach the zone.
 const zones=Array.from({length:4},(_,i)=>({id:i,white:0,anchorCells:0}));
 const zone=(r,c)=>(r>=Math.ceil(n/2)?2:0)+(c>=Math.ceil(n/2)?1:0);
 for(const k of at.keys()){const [r,c]=k.split(',').map(Number);zones[zone(r,c)].white++;}
 const known=new Set(),done=new Set();
 const fill=s=>{done.add(s.id);for(const cell of s.cells)known.add(cell.join(','));};
 anchors.forEach(fill);
 for(const k of known){const [r,c]=k.split(',').map(Number);zones[zone(r,c)].anchorCells++;}
 const activeZones=zones.filter(z=>z.white),zoneCoverage=pct(activeZones.filter(z=>z.anchorCells>0).length,activeZones.length);
 const waves=[{wave:0,unlocked:anchors.length,slotsDone:done.size,knownCells:known.size,coverage:pct(known.size,at.size)}];
 // Hypothetical threshold model: easy clues solved first; medium/hard need
 // at least 40%/65% crossing letters. Unknown difficulty is never assumed easy.
 // These are design assumptions, NOT measured success probabilities.
 const threshold={medium:.40,hard:.65,unknown:Infinity,easy:0};
 const support=s=>s.cells.filter(cell=>known.has(cell.join(','))).length;
 for(let wave=1;wave<=slots.length;wave++){
  const ready=slots.filter(s=>!done.has(s.id)&&support(s)>=Math.ceil(s.length*threshold[labels.get(s.id)]));
  if(!ready.length)break;
  ready.forEach(fill);
  waves.push({wave,unlocked:ready.length,slotsDone:done.size,knownCells:known.size,coverage:pct(known.size,at.size)});
 }
 const unresolved=slots.filter(s=>!done.has(s.id)).map(s=>({id:s.id,difficulty:labels.get(s.id),crossingLetters:support(s),length:s.length}));
 // Connected components among unsolved slots: clustered bottlenecks.
 const rest=new Set(unresolved.map(s=>s.id)),clusters=[];
 while(rest.size){
  const first=rest.values().next().value,queue=[first];rest.delete(first);
  for(let i=0;i<queue.length;i++)for(const other of edges.get(queue[i]))if(rest.delete(other))queue.push(other);
  clusters.push(queue.sort());
 }
 clusters.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
 const target=PROFILES[profile],total=slots.length;
 const distributionScore=Math.max(0,100-50*(['easy','medium','hard'].reduce((sum,d)=>sum+Math.abs(counts[d]/total-target[d]),0)+counts.unknown/total));
 const coverage=pct(done.size,total),earlyCoverage=waves[0].coverage;
 const confidence=pct(total-counts.unknown,total);
 const score=Math.round(.30*distributionScore+.20*zoneCoverage+.30*coverage+.10*earlyCoverage+.10*confidence);
 const warnings=[];
 if(counts.unknown)warnings.push('difficulty-metadata-missing');
 if(!anchors.length)warnings.push('no-easy-entry');
 if(zoneCoverage<100)warnings.push('anchor-zone-gap');
 if(unresolved.length)warnings.push('simulated-stall');
 if(clusters[0]?.length>=Math.ceil(total*.15))warnings.push('large-unresolved-cluster');
 // Suggest review of unresolved bridge slots that touch many unresolved neighbors.
 // No change to clues, no inferred difficulty labels, no answer text.
 const blocked=new Set(unresolved.map(s=>s.id));
 const suggestions=unresolved.map(s=>({...s,unresolvedNeighbors:[...edges.get(s.id)].filter(id=>blocked.has(id)).length}))
  .sort((a,b)=>b.unresolvedNeighbors-a.unresolvedNeighbors||b.crossingLetters/b.length-a.crossingLetters/a.length||a.id.localeCompare(b.id))
  .slice(0,8).map(s=>({slotId:s.id,action:s.difficulty==='unknown'?'classify-difficulty':'review-for-clearer-alternative',unresolvedNeighbors:s.unresolvedNeighbors}));
 return {version:1,profile,targets:target,counts,slotCount:total,whiteCells:at.size,score,
  scoreType:'heuristic-not-human-validation',difficultyCoverage:confidence,anchorSlots:anchors.map(s=>s.id),zoneCoverage,zones,
  waves,simulatedSlotCoverage:coverage,unresolved,clusters,suggestions,warnings,
  humanValidated:false,publishable:false};
}
return Object.freeze({PROFILES,evaluate});
});