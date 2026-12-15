#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),X=require('../crossword-experience-v2.js');
try{
 const [input,output,profile='balanced']=process.argv.slice(2);
 if(!input||!output||path.resolve(input)===path.resolve(output))throw Error('Usage: node tools/experience_v2.cjs generator-report.json new-output.json [relaxed|balanced|challenge]');
 const report=JSON.parse(fs.readFileSync(input,'utf8'));
 if(!Array.isArray(report.results))throw Error('Expected generator report');
 const results=report.results.map(r=>({fingerprint:r.fingerprint,experience:X.evaluate(r.mask,r.audit,profile)}));
 fs.writeFileSync(output,JSON.stringify({profile,publishable:false,results},null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({profile,evaluated:results.length,publishable:false}));
}catch(e){console.error(e.message);process.exitCode=1;}