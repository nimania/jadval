/* Bridge the existing private Firestore bank connector to Studio 2.0.
 * This adapter is deliberately read-only: no bank migration, edits or publishing.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root){
  root.JADVAL_READ_ONLY_STUDIO=true;
  root.JADVAL_DISABLE_PUBLIC_STATS=true;
  root.JadvalStudioV2CloudAdapter=api;
  if(root.JadvalStudioV2&&root.JadvalBackup)root.JadvalApp=api.create(root.JadvalStudioV2,root.JadvalBackup);
 }
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function create(studio,backup){
  if(!studio||typeof studio.getBankRows!=='function'||typeof studio.setBankRows!=='function'||typeof studio.clearBankRows!=='function')
   throw new Error('Studio 2.0 bank adapter is incomplete.');
  if(!backup||typeof backup.readState!=='function'||typeof backup.put!=='function')
   throw new Error('Jadval backup adapter is unavailable.');
  return Object.freeze({
   localReady:Promise.resolve(),
   getLocal:()=>studio.getBankRows(),
   pendingCount:async()=>{
    const state=await backup.readState();
    return state['pending-cloud-edits']?.entries?.length||0;
   },
   backupPendingEntry:async item=>{
    const state=await backup.readState();
    const pending=state['pending-cloud-edits']||{entries:[],history:[]};
    pending.entries=Array.isArray(pending.entries)?pending.entries:[];
    pending.history=Array.isArray(pending.history)?pending.history:[];
    pending.history.push({item:{...item},savedAt:new Date().toISOString()});
    const index=pending.entries.findIndex(row=>row.id===item.id);
    if(index>=0)pending.entries[index]={...item};else pending.entries.push({...item});
    await backup.put('pending-cloud-edits',pending);
   },
   useCloudRows:rows=>studio.setBankRows(rows,'بانک مرکزی Firestore'),
   hideCloudRows:()=>studio.clearBankRows(),
   grantEditorView:()=>{}
  });
 }
 return Object.freeze({create});
});