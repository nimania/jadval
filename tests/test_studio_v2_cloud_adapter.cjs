'use strict';
const assert=require('node:assert/strict');
const Adapter=require('../studio-v2-cloud-adapter.js');

async function run(){
 let rows=[],source='';
 const studio={
  getBankRows:()=>rows.map(row=>({...row})),
  setBankRows:(next,nextSource)=>{rows=next.map(row=>({...row}));source=nextSource;},
  clearBankRows:()=>{rows=[];source='';}
 };
 const state={bank:{entries:[{id:'local',answer:'محلی'}]}};
 const writes=[];
 const backup={
  readState:async()=>JSON.parse(JSON.stringify(state)),
  put:async(key,value)=>{state[key]=JSON.parse(JSON.stringify(value));writes.push(key);}
 };
 const app=Adapter.create(studio,backup);
 await app.localReady;
 assert.equal(await app.pendingCount(),0);
 app.useCloudRows([{id:'central-1',answer:'اسپرسو',clue:'قهوهٔ غلیظ'}]);
 assert.equal(source,'بانک مرکزی Firestore');
 assert.equal(app.getLocal()[0].id,'central-1');
 app.getLocal()[0].answer='دستکاری بیرونی';
 assert.equal(app.getLocal()[0].answer,'اسپرسو','getLocal must return copies');
 await app.backupPendingEntry({id:'central-1',answer:'اسپرسو'});
 assert.equal(await app.pendingCount(),1);
 assert.deepEqual(writes,['pending-cloud-edits']);
 app.hideCloudRows();
 assert.equal(app.getLocal().length,0);
 assert.equal(source,'');
 console.log('Studio v2 cloud adapter tests passed.');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
