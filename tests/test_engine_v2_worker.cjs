const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const listeners=[],posted=[],root=path.join(__dirname,'..');
const context=vm.createContext({console,Date,Math,Map,Set,Array,Object,Number,String,Error,Promise,
 importScripts:(...files)=>{for(const file of files){const name=file.replace(/^\.\//,'');vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});}},
 addEventListener:(type,fn)=>{if(type==='message')listeners.push(fn);},
 postMessage:msg=>posted.push(msg)
});
context.self=context;context.globalThis=context;
vm.runInContext(fs.readFileSync(path.join(root,'engine-v2-worker.js'),'utf8'),context,{filename:'engine-v2-worker.js'});
assert.equal(typeof context.JadvalV2Generator.generate,'function');
assert.equal(typeof context.JadvalClassic.build,'function');
for(const listener of listeners)listener({data:{action:'generate',id:'smoke',rows:[],options:{}}});
assert.equal(posted.length,1);assert.equal(posted[0].id,'smoke');assert.equal(posted[0].report.status,'unsolved');
assert.equal(posted[0].report.reports[0].status,'empty-pool');
console.log('Studio v2 worker: browser globals load, local message routing and empty-bank diagnostics passed.');
