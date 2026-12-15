#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {runOrder}=require('../order-v2.cjs');
try{
 const [snapshotFile,orderFile,outputFile,...rest]=process.argv.slice(2);
 if(!snapshotFile||!orderFile||!outputFile||rest.length)throw Error('کاربرد: node tools/order_v2.cjs snapshot.json order.json result.json');
 if([snapshotFile,orderFile].some(p=>path.resolve(p)===path.resolve(outputFile)))throw Error('فایل ورودی نباید بازنویسی شود.');
 const load=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
 const result=runOrder(load(orderFile),load(snapshotFile));
 fs.writeFileSync(outputFile,JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:result.status,generated:result.generated,publishable:false,reason:result.reason||null}));
 if(result.status!=='complete')process.exitCode=2;
}catch(error){console.error(error.message);process.exitCode=1;}