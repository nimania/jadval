/* Jadval Studio 2.0 — local-only browser controller. */
'use strict';
(()=>{
const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('fa-IR').format(n);
const state={rows:[],report:null,selected:null,worker:null,source:'',drafts:[],options:null,reviews:new Map()};
const setStatus=(id,message,kind)=>{const el=$(id);el.textContent=message;el.className=kind?'note '+kind:'note';};
function setBusy(on){$('generate').disabled=on||!state.rows.length;$('stop').disabled=!on;$('loadLocal').disabled=on;$('bankFile').disabled=on;$('clearBank').disabled=on||!state.rows.length;}
function openBankDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('jadval-studio',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('state'))req.result.createObjectStore('state');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function loadLocal(){
 const db=await openBankDB();try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('state','readonly'),req=tx.objectStore('state').get('bank');
  req.onsuccess=()=>resolve(req.result?.entries||[]);req.onerror=()=>reject(req.error);
 });}finally{db.close();}
}
function parseRows(payload){
 const rows=Array.isArray(payload)?payload:Array.isArray(payload?.entries)?payload.entries:
  Array.isArray(payload?.state?.entries)?payload.state.entries:null;
 if(!rows||!rows.length)throw Error('فایل، آرایهٔ مدخل‌ها یا فیلد entries معتبر ندارد.');
 if(rows.some(x=>!x||typeof x!=='object'||typeof x.answer!=='string'))throw Error('ساختار پاسخ‌ها معتبر نیست.');
 return rows.map(x=>({...x}));
}
function resetResults(){state.report=null;state.selected=null;state.options=null;state.reviews.clear();$('resultsPanel').hidden=true;$('selectedPanel').hidden=true;}
function refreshStats(){
 const summary=JadvalEngineV2Core.inspectBank(state.rows,{minLength:3,maxLength:15});
 $('bankStats').hidden=false;
 $('statTotal').textContent=fmt(summary.rawCount);
 $('statApproved').textContent=fmt(summary.statuses.approved);
 $('statCandidate').textContent=fmt(summary.statuses.candidate);
 $('statLexicon').textContent=fmt(summary.statuses['lexicon-only']);
 $('statUnique').textContent=fmt(summary.uniqueAnswers);
 const topics=[...new Set(state.rows.flatMap(x=>JadvalEngineV2Core.topicsFor(x)))].sort((a,b)=>a.localeCompare(b,'fa'));
 $('topic').replaceChildren(new Option('همهٔ موضوع‌ها',''),...topics.map(x=>new Option(x,x)));
 $('clearBank').disabled=false;$('generate').disabled=false;
 setStatus('bankStatus','بانک در حافظهٔ همین صفحه آماده است: '+fmt(summary.rawCount)+' مدخل، '+fmt(summary.statuses.approved)+' تأیید کامل، '+fmt(summary.statuses.candidate)+' نامزد پیش‌نویس. فایل یا داده‌ای به سرور ارسال نشده است.','good');
}
$('loadLocal').onclick=async()=>{
 try{const rows=await loadLocal();if(!rows.length)throw Error('در حافظهٔ مرورگر بانک پیدا نشد. از کارگاه اصلی خروجی JSON بگیر.');state.rows=rows;state.source='IndexedDB محلی';resetResults();refreshStats();}
 catch(e){setStatus('bankStatus',e.message,'warn');}
};
$('bankFile').onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{if(file.size>50000000)throw Error('فایل بیش از ۵۰ مگابایت است.');const rows=parseRows(JSON.parse(await file.text()));state.rows=rows;state.source='فایل JSON محلی';resetResults();refreshStats();}
 catch(err){setStatus('bankStatus','ورود ناموفق: '+err.message,'error');}
 finally{e.target.value='';}
};
$('clearBank').onclick=()=>{
 if(state.worker)state.worker.terminate();state.worker=null;state.rows=[];state.report=null;state.selected=null;state.source='';state.options=null;state.reviews.clear();
 $('bankStats').hidden=true;$('resultsPanel').hidden=true;$('selectedPanel').hidden=true;$('generate').disabled=true;$('clearBank').disabled=true;
 setStatus('bankStatus','بانک از حافظهٔ این صفحه پاک شد؛ پایگاه اصلی مرورگر یا فایل تغییر نکرد.');setBusy(false);
};
function explainStatus(status){
 return ({solved:'حل شد',candidate:'نامزد مناسب','unsupported-crossings':'تقاطع بدون پشتیبانی کافی','missing-lengths':'کمبود پاسخ در یک طول','length-capacity':'ظرفیت ناکافی طول پاسخ','archive-similarity':'شباهت با آرشیو','collection-similarity':'شباهت با جدول دیگر همین دسته','duplicate-mask':'الگوی تکراری','invalid-geometry':'هندسه نامعتبر','budget-exhausted':'بودجه جست‌وجو تمام شد','audit-failed':'رد ممیزی مستقل','topic-capacity':'کمبود مدخل موضوعی برای شبکه','topic-quota-failed':'سهم موضوع کافی نیست','empty-pool':'بانک قابل استفاده خالی است','no-generated-masks':'الگویی ساخته نشد','unsolved':'حل کامل پیدا نشد'})[status]||status;
}
function renderReport(report){
 state.report=report;$('resultsPanel').hidden=false;$('selectedPanel').hidden=true;
 $('reportSummary').replaceChildren();
 const stats=[['جدول کامل',report.generated],['هدف',report.requested],['پاسخ یکتا در موتور',report.candidateAnswers],['مدخل‌های کنارگذاشته‌شده',report.excludedRecords],['زمان (ثانیه)',(report.elapsedMs/1000).toFixed(1)]];
 for(const [label,value] of stats){const box=document.createElement('div');box.className='stat';const b=document.createElement('b');b.textContent=fmt(value??0);const span=document.createElement('span');span.textContent=label;box.append(b,span);$('reportSummary').append(box);}
 const list=$('results');list.replaceChildren();
 report.results.forEach((item,index)=>{
  const card=document.createElement('article');card.className='result-card'+(state.selected===index?' selected':'');
  const h=document.createElement('h3');h.textContent='طرح '+fmt(index+1)+' · '+fmt(item.audit.slots.length)+' سرنخ';
  const p=document.createElement('p');p.textContent='امتیاز تجربه: '+fmt(item.experience?.score??0)+' از ۱۰۰ · پوشش شبیه‌سازی: '+fmt(item.experience?.simulatedSlotCoverage??0)+'٪';
  const q=document.createElement('p');q.textContent='ورودی آسان: '+fmt(item.experience?.anchorSlots.length??0)+' · ناحیه‌های دارای ورودی: '+fmt(item.experience?.zoneCoverage??0)+'٪';
  const btn=document.createElement('button');btn.className='primary';btn.textContent='بررسی این جدول';btn.onclick=()=>selectResult(index);
  if(report.topic){const t=document.createElement('p');t.textContent='سهم موضوع: '+fmt(Math.round((item.topicShare||0)*100))+'٪';card.append(h,p,q,t,btn);}else card.append(h,p,q,btn);list.append(card);
 });
 const diag=$('diagnostics');diag.replaceChildren();
 const failures=report.reports.filter(x=>x.status!=='solved');
 if(failures.length){
  const h=document.createElement('h3');h.textContent='گزارش تلاش‌های ناموفق';diag.append(h);
  const table=document.createElement('table'),head=document.createElement('tr');
  for(const label of ['وضعیت','توضیح']){const th=document.createElement('th');th.textContent=label;head.append(th);}
  table.append(head);
  failures.slice(0,12).forEach(item=>{const tr=document.createElement('tr'),a=document.createElement('td'),b=document.createElement('td');a.textContent=explainStatus(item.status);b.textContent=(item.deficits||[]).map(d=>d.length+' حرفی: '+d.available+'/'+d.required).join('، ')||((item.assessment?.missingLengths||[]).join('، ')||'بدون جزئیات اضافی');tr.append(a,b);table.append(tr);});
  diag.append(table);
 }
 if(!report.generated)setStatus('generateStatus','جدول کامل پیدا نشد. '+report.reports.map(x=>explainStatus(x.status)).join('؛ '),'warn');
 else setStatus('generateStatus',fmt(report.generated)+' جدول کامل ساخته و ممیزی ساختاری شده‌اند. هیچ‌کدام مجوز انتشار ندارند.','good');
}
function selectResult(index){
 state.selected=index;const item=state.report?.results?.[index];if(!item)return;
 $('showAnswers').checked=false;renderReview(item);
 $('selectedPanel').hidden=false;$('selectedTitle').textContent='جدول منتخب '+fmt(index+1);
 $('selectedMeta').textContent=fmt(item.mask.length)+'×'+fmt(item.mask.length)+' · '+fmt(item.audit.slots.length)+' سرنخ · امتیاز تجربه '+fmt(item.experience.score)+'/۱۰۰ · اثرانگشت '+item.fingerprint.slice(0,12);
 document.querySelectorAll('.result-card').forEach((el,i)=>el.classList.toggle('selected',i===index));
 renderSelected(item);
}
function renderSelected(item){
 const size=item.mask.length,grid=$('puzzleGrid');grid.style.gridTemplateColumns='repeat('+(size+1)+',clamp(20px,2.4vw,31px))';grid.style.setProperty('--grid-columns',String(size+1));grid.replaceChildren();
 const labels=JadvalReviewV2.gridLabels(item.mask);const axis=value=>{const el=document.createElement('div');el.className='cell axis';el.textContent=value===''?'':fmt(value);grid.append(el);};
 labels.columns.forEach(axis);axis('');
 const show=$('showAnswers').checked;
 for(let r=0;r<size;r++)for(let c=0;c<size;c++){
  const cell=document.createElement('div');cell.className=item.mask[r][c]?'cell block':'cell blank';
  if(!item.mask[r][c]&&show)cell.textContent=item.puzzle.grid[r][c]||'';
  grid.append(cell);if(c===size-1)axis(labels.rows[r]);
 }
 const details=item.audit.slots;
 const renderClues=(direction,target)=>{
  target.replaceChildren();
  details.filter(x=>x.direction===direction).sort((a,b)=>a.group-b.group||a.sequence-b.sequence).forEach(entry=>{
   const li=document.createElement('li'),b=document.createElement('b');
   b.textContent=fmt(entry.group)+'.'+fmt(entry.sequence)+' ';
   li.append(b,document.createTextNode(entry.clue));target.append(li);
  });
 };
 renderClues('across',$('acrossClues'));renderClues('down',$('downClues'));
 const exp=item.experience,box=$('experienceDetails');box.replaceChildren();
 const title=document.createElement('h3');title.textContent='گزارش تجربهٔ حل';box.append(title);
 const p=document.createElement('p');p.className='muted';p.textContent='امتیاز اکتشافی '+fmt(exp.score)+'/۱۰۰؛ توزیع دشواری: آسان '+fmt(exp.counts.easy)+'، متوسط '+fmt(exp.counts.medium)+'، سخت '+fmt(exp.counts.hard)+'، نامشخص '+fmt(exp.counts.unknown)+'. پوشش فرضی سرنخ‌ها '+fmt(exp.simulatedSlotCoverage)+'٪؛ پوشش نقاط ورود در چهار ناحیه '+fmt(exp.zoneCoverage)+'٪.';box.append(p);
 if(exp.warnings.length){const ul=document.createElement('ul');ul.className='warning-list';for(const warning of exp.warnings){const li=document.createElement('li');li.textContent=({'difficulty-metadata-missing':'برخی پاسخ‌ها درجه دشواری معتبر ندارند.','no-easy-entry':'جدول نقطه ورود آسان ندارد.','anchor-zone-gap':'در یک یا چند ناحیه ورودی آسان وجود ندارد.','simulated-stall':'در شبیه‌سازی فرضی بخشی از سرنخ‌ها باز نمی‌شوند.','large-unresolved-cluster':'خوشه بزرگی از سرنخ‌های حل‌نشده وجود دارد.'})[warning]||warning;ul.append(li);}box.append(ul);}
 const suggestion=exp.suggestions||[];if(suggestion.length){const h=document.createElement('h4');h.textContent='پیشنهاد برای بازبینی';box.append(h);const ul=document.createElement('ul');ul.className='warning-list';suggestion.forEach(x=>{const li=document.createElement('li');li.textContent=x.slotId+': '+(x.action==='classify-difficulty'?'درجه دشواری را مشخص کن':'سرنخ جایگزین روشن‌تری بررسی کن')+'؛ همسایه حل‌نشده: '+fmt(x.unresolvedNeighbors);ul.append(li);});box.append(ul);}
}
$('showAnswers').onchange=()=>{if(state.selected!==null)renderSelected(state.report.results[state.selected]);};
$('generate').onclick=()=>{
 if(!state.rows.length||state.worker)return;
 if(window.JADVAL_READ_ONLY_STUDIO && (!window.JadvalCloud?.isReady() || state.source!=='بانک مرکزی Firestore')){
  setStatus('generateStatus','برای تولید در Studio 2.0 باید به بانک مرکزی Firestore با حساب مدیر متصل باشی. ورود فایل محلی یا بانک مرورگر برای تولید این نسخه کافی نیست.','warn');return;
 }
 const seed=Number($('seed').value);if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295){setStatus('generateStatus','Seed باید عدد صحیح بین صفر و ۴۲۹۴۹۶۷۲۹۵ باشد.','error');return;}
 const options={mode:$('bankMode').value,count:Number($('count').value),seed,
  maxMasks:Number($('maxMasks').value),totalMs:30000,perMaskMs:6000,limitNodes:140000,
  experienceProfile:$('profile').value,topic:$('topic').value,difficulty:$('difficulty').value,size:Number($('size').value),minTopicShare:$('topic').value?Number($('topicQuota').value)/100:0};
 state.report=null;state.selected=null;state.reviews.clear();state.options=options;$('resultsPanel').hidden=true;$('selectedPanel').hidden=true;
 setBusy(true);setStatus('generateStatus','موتور در حال ساخت و حل شبکه‌هاست. این فرایند روی Web Worker اجرا می‌شود؛ می‌توانی آن را متوقف کنی.','');
 const worker=new Worker('./engine-v2-worker.js');state.worker=worker;
 worker.onmessage=e=>{
  if(e.data?.error){setStatus('generateStatus','خطای موتور: '+e.data.error,'error');}
  else renderReport(e.data.report);
  worker.terminate();state.worker=null;setBusy(false);
 };
 worker.onerror=e=>{setStatus('generateStatus','خطای Web Worker: '+e.message,'error');worker.terminate();state.worker=null;setBusy(false);};
 worker.postMessage({action:'generate',id:String(Date.now()),rows:state.rows,options});
};
$('stop').onclick=()=>{if(state.worker){state.worker.terminate();state.worker=null;setBusy(false);setStatus('generateStatus','جست‌وجو به درخواست کاربر متوقف شد.');}};
function renderReview(item){
 const model=JadvalReviewV2,current=model.normalize(state.reviews.get(item.fingerprint));
 const box=$('reviewChecks');box.replaceChildren();
 const update=()=>{const completed=[...box.querySelectorAll('input:checked')].map(e=>e.value);
  const review=model.normalize({completed,reviewer:$('reviewer').value,notes:$('reviewNotes').value});
  state.reviews.set(item.fingerprint,review);$('reviewStatus').textContent=fmt(review.completed.length)+' از '+fmt(model.CHECKS.length)+' بررسی انجام شد؛ مجوز انتشار صادر نشده است.';};
 for(const c of model.CHECKS){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=c.id;input.checked=current.completed.includes(c.id);input.onchange=update;label.append(input,document.createTextNode(c.label));box.append(label);}
 $('reviewer').value=current.reviewer;$('reviewNotes').value=current.notes;$('reviewer').oninput=update;$('reviewNotes').oninput=update;update();
}
function selectedPayload(){
 if(state.selected===null)throw Error('ابتدا یک جدول را انتخاب کن.');
 const item=state.report.results[state.selected];
 return {schema:'jadval-v2-draft',version:2,createdAt:new Date().toISOString(),source:state.source,
  settings:{size:item.mask.length,topic:state.options?.topic||'',minTopicShare:state.options?.minTopicShare??0,profile:state.options?.experienceProfile||$('profile').value,mode:state.options?.mode||$('bankMode').value,seed:state.options?.seed??Number($('seed').value)},
  publishable:false,editorialApproval:'pending',review:JadvalReviewV2.normalize(state.reviews.get(item.fingerprint)),result:item};
}
function download(name,data){
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('downloadDraft').onclick=()=>{try{download('jadval-v2-draft-'+Date.now()+'.json',selectedPayload());}catch(e){setStatus('generateStatus',e.message,'warn');}};
$('printDraft').onclick=()=>window.print();
$('downloadReport').onclick=()=>{if(state.report?.reports)download('jadval-v2-report-'+Date.now()+'.json',state.report);else setStatus('generateStatus','گزارش دسته در پیش‌نویس ذخیره‌شده موجود نیست.','warn');};
function openDraftDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('jadval-studio-v2-drafts',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('drafts'))req.result.createObjectStore('drafts',{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function allDrafts(){const db=await openDraftDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readonly'),req=tx.objectStore('drafts').getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});}finally{db.close();}}
async function saveDraft(){
 const payload=selectedPayload(),id=payload.result.fingerprint+'-'+Date.now();payload.id=id;payload.savedLocally=true;
 const db=await openDraftDB();try{await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(payload);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}finally{db.close();}
 await refreshDrafts();setStatus('generateStatus','پیش‌نویس روی همین دستگاه ذخیره شد؛ به بانک مرکزی یا سایت ارسال نشده است.','good');
}
async function refreshDrafts(){
 state.drafts=await allDrafts();const box=$('savedList');box.replaceChildren();
 if(!state.drafts.length){const p=document.createElement('p');p.className='muted';p.textContent='هنوز پیش‌نویسی ذخیره نشده است.';box.append(p);return;}
 state.drafts.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 state.drafts.forEach(d=>{
  const row=document.createElement('div');row.className='saved-row';
  const info=document.createElement('span');info.textContent=new Date(d.createdAt).toLocaleString('fa-IR')+' · '+d.result.mask.length+'×'+d.result.mask.length+' · '+d.result.fingerprint.slice(0,10);
  const actions=document.createElement('span');
  const open=document.createElement('button');open.textContent='بازکردن';open.onclick=()=>{state.report={results:[d.result]};state.selected=0;state.options=d.settings||null;state.reviews.set(d.result.fingerprint,JadvalReviewV2.normalize(d.review));$('showAnswers').checked=false;renderReview(d.result);$('resultsPanel').hidden=true;$('selectedPanel').hidden=false;$('selectedTitle').textContent='پیش‌نویس ذخیره‌شده';$('selectedMeta').textContent='ذخیره محلی · نیازمند بازبینی';renderSelected(d.result);};
  const exportBtn=document.createElement('button');exportBtn.textContent='خروجی';exportBtn.onclick=()=>download('jadval-saved-'+d.id+'.json',d);
  actions.append(open,exportBtn);row.append(info,actions);box.append(row);
 });
}
$('saveDraft').onclick=async()=>{try{await saveDraft();}catch(e){setStatus('generateStatus','ذخیره محلی ناموفق: '+e.message,'error');}};
refreshDrafts().catch(e=>{$('savedList').textContent='ذخیره محلی در این مرورگر در دسترس نیست: '+e.message;});
function setBankRows(rows,source='بانک مرکزی Firestore'){
 if(!Array.isArray(rows))throw Error('ساختار بانک مرکزی معتبر نیست.');
 state.rows=rows.map(row=>({...row}));state.source=source;resetResults();refreshStats();setBusy(false);
 setStatus('bankStatus','بانک مرکزی بارگذاری شد: '+fmt(state.rows.length)+' مدخل. تولید فقط از همین نسخهٔ متصل انجام می‌شود.','good');
 return state.rows.length;
}
function clearBankRows(){
 if(state.worker){state.worker.terminate();state.worker=null;}
 state.rows=[];state.source='';resetResults();$('bankStats').hidden=true;$('generate').disabled=true;$('clearBank').disabled=true;
 setStatus('bankStatus','دسترسی به بانک مرکزی بسته شد. برای استفاده دوباره، «دریافت آخرین نسخه» را بزن.','warn');setBusy(false);
}
function getBankRows(){return state.rows.map(row=>({...row}));}
window.JadvalStudioV2=Object.freeze({getBankRows,setBankRows,clearBankRows});
})();