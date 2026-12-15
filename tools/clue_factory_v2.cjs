#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),F=require('../clue-factory-v2.js');
try{
 const [action,bankFile,outFile,extraFile]=process.argv.slice(2);
 if(!['plan','stage'].includes(action)||!bankFile||!outFile||action==='stage'&&!extraFile)
  throw Error('Usage: node tools/clue_factory_v2.cjs plan|stage bank.json new-output.json [generator-report-or-proposals.json]');
 if([bankFile,extraFile].filter(Boolean).some(x=>path.resolve(x)===path.resolve(outFile)))throw Error('Output must not overwrite input');
 const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
 const b=read(bankFile),rows=Array.isArray(b)?b:b.entries;
 const extra=extraFile?read(extraFile):{};
 const result=action==='plan'?F.plan(rows,extra):F.stage(rows,Array.isArray(extra)?extra:extra.proposals);
 fs.writeFileSync(outFile,JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({action,publishable:false,queued:result.queue?.length,review:result.reviewQueue?.length,staged:result.staged?.length,rejected:result.rejected?.length}));
}catch(e){console.error(e.message);process.exitCode=1;}