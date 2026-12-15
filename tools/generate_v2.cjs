#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {generate}=require('../engine-v2-generator.js');
try{
 const [bankFile,outputFile,optionsFile]=process.argv.slice(2);
 if(!bankFile||!outputFile)throw Error('Usage: node tools/generate_v2.cjs bank.json output.json [options.json]');
 if(path.resolve(bankFile)===path.resolve(outputFile)||optionsFile&&path.resolve(optionsFile)===path.resolve(outputFile))
  throw Error('Output must not overwrite an input');
 const raw=JSON.parse(fs.readFileSync(bankFile,'utf8'));
 const rows=Array.isArray(raw)?raw:raw.entries;
 const options=optionsFile?JSON.parse(fs.readFileSync(optionsFile,'utf8')):{};
 const report=generate(rows,options);
 fs.writeFileSync(outputFile,JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:report.status,generated:report.generated,requested:report.requested,publishable:false}));
 if(report.status!=='complete')process.exitCode=2;
}catch(e){console.error(e.message);process.exitCode=1;}