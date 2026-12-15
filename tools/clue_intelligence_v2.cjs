#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),I=require('../clue-intelligence-v2.js');
try{
 const [action,input,out,extra]=process.argv.slice(2);
 if(!['prepare','compose','rank'].includes(action)||!input||!out||(action!=='prepare'&&!extra))throw Error('Usage: node tools/clue_intelligence_v2.cjs prepare plan.json output.json | compose bank.json output.json cards.json | rank bank.json output.json proposals.json');
 if([input,extra].filter(Boolean).some(x=>path.resolve(x)===path.resolve(out)))throw Error('Output must not overwrite input');
 const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
 const raw=read(input);let result;
 if(action==='prepare')result=I.prepare(raw);
 else {
  const b=Array.isArray(raw)?raw:raw.entries, x=read(extra);
  if(action==='compose'){
   const composed=I.compose(Array.isArray(x)?x:x.cards);
   result={...I.rank(b,composed.proposals),skipped:composed.skipped};
  }else result=I.rank(b,Array.isArray(x)?x:x.proposals);
 }
 fs.writeFileSync(out,JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({action,staged:result.staged?.length,rejected:result.rejected?.length,tasks:result.tasks?.length,publishable:false}));
}catch(e){console.error(e.message);process.exitCode=1;}