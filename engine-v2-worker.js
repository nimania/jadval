/* Local-only Web Worker for Jadval Studio v2. */
'use strict';
importScripts('./engine-v2-core.js','./classic-patterns.js','./classic-solver-worker.js','./crossword-experience-v2.js','./engine-v2-generator.js');
self.addEventListener('message',event=>{
 const data=event.data||{};
 if(data.action!=='generate')return;
 try{
  const report=self.JadvalV2Generator.generate(data.rows||[],data.options||{});
  self.postMessage({id:data.id,report});
 }catch(error){
  self.postMessage({id:data.id,error:String(error&&error.message||error)});
 }
});
