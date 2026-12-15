const assert=require('node:assert/strict');
const G=require('../engine-v2-generator.js'), C=require('../engine-v2-core.js'), P=require('../classic-patterns.js');
// Synthetic strings are test fixtures only; never Persian lexical content.
const m=[
'#....#.........','#....#.........','#..............','..........#...#',
'...##.....#....','....##.....#...','...............','###.........###',
'...............','...#.....##....','....#.....##...','#...#..........',
'..............#','.........#....#','.........#....#'].map(r=>[...r].map(c=>c==='#'));
assert(P.valid(m));
const rotated=m.map((_,r)=>m.map((row,c)=>m[14-c][r]));
assert.equal(G.distance(m,rotated),0);assert.equal(G.fingerprint(m),G.fingerprint(rotated));
const other=P.build(15,31337,4,[]).find(x=>G.distance(x,m)>=18);
assert(other,'need a genuinely different valid geometry');
let seed=41397; const abc=[...'آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی'];
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const rows=[],seen=new Set();
for(const mask of [m,other]){
 const grid=mask.map(row=>row.map(b=>b?'':abc[Math.floor(rand()*abc.length)]));
 for(const s of C.extractSlots(mask)){
  const answer=s.cells.map(([r,c])=>grid[r][c]).join('');
  assert(!seen.has(answer),'fixture answer repeated');seen.add(answer);
  rows.push({id:'fixture-'+rows.length,answer,clue:'سرنخ آزمونی '+rows.length,category:'آزمون',difficulty:'medium'});
 }
}
const report=G.generate(rows,{mode:'draft',masks:[m,rotated,other],count:2,totalMs:20000,perMaskMs:8000,experienceProfile:'balanced'});
assert.equal(report.generated,2,JSON.stringify(report.reports));
assert.equal(report.status,'complete');assert(report.results.every(r=>r.experience?.profile==='balanced'&&r.experience.publishable===false));assert.equal(report.publishable,false);
assert(report.results.every(r=>r.audit.passed&&!r.publishable&&r.puzzle.meta.status==='draft'));
assert(G.distance(report.results[0].mask,report.results[1].mask)>=18);
assert(report.reports.some(r=>r.status==='duplicate-mask'));
const r=G.generate(rows,{masks:[m],count:1});
assert.equal(r.generated,0);assert.equal(r.reports[0].status,'empty-pool');
const archive=G.generate(rows,{mode:'draft',masks:[rotated],archiveMasks:[m],count:1});
assert.equal(archive.generated,0);assert.equal(archive.reports[0].status,'archive-similarity');
const insufficient=G.generate(rows.slice(0,1),{mode:'draft',masks:[m],count:1});
assert.equal(insufficient.reports[0].status,'length-capacity');
const solved=report.results[0];
const records=new Map(rows.map(x=>[x.answer,x]));
const bad=JSON.parse(JSON.stringify(solved.puzzle));bad.clues.horizontal['1'][0]='wrong';
assert(!G.audit(solved.mask,bad,records).passed);
const empty=JSON.parse(JSON.stringify(solved.puzzle));
const [rr,cc]=C.extractSlots(solved.mask)[0].cells[0];empty.grid[rr][cc]='';
assert(!G.audit(solved.mask,empty,records).passed);
assert.throws(()=>G.generate(rows,{mode:'draft',count:0}));
console.log('V2: two independent 15x15 synthetic fixtures solved and audited; D4 novelty, archive, capacity and draft gates passed.');