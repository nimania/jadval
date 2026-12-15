/* Conversation order contract. Local-only; never uploads, writes the bank or publishes. */
'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const Core=require('./engine-v2-core.js'),Generator=require('./engine-v2-generator.js'),Snapshot=require('./central-snapshot-v2.js'),Safety=require('./cloud-safety.js');
const digest=x=>createHash('sha256').update(Safety.canonical(x),'utf8').digest('hex');
const digits=x=>String(x).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660));
const fields=new Set(['schema','شناسه','درخواست','موضوع','مخاطب','اندازه','تعداد','حداقل سهم موضوع','دشواری','سبک سرنخ','مقصد','وضعیت بانک']);
const levels={'آسان':['easy','relaxed'],'متوسط':['medium','balanced'],'سخت':['hard','challenge']};
const destinations=['پیش‌نویس','پیام ما','پیام جدول','چاپ','آزمایشی'];
function string(x,fallback,max){if(x===undefined)return fallback;if(typeof x!=='string'||x.length>max)throw Error('متن سفارش معتبر نیست.');return x.trim();}
function whole(x,fallback,min,max,percent=false){
 if(x===undefined)return fallback;
 const raw=digits(x).trim().replace(percent?/[٪%]$/:/$^/,'').trim();
 if(!/^\d+$/.test(raw))throw Error('عدد سفارش معتبر نیست.');
 const n=Number(raw);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('عدد سفارش خارج از محدوده است.');return n;
}
function normalizeOrder(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||input.schema!=='jadval-order-v1'||Object.keys(input).some(k=>!fields.has(k)))throw Error('قالب سفارش فارسی معتبر نیست.');
 const id=string(input['شناسه'],'',100);
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(id))throw Error('شناسه سفارش لازم است.');
 const topic=Core.normalizeTopic(string(input['موضوع'],'',160));
 if(topic&&!/[\u0600-\u06ff]/u.test(topic))throw Error('نام موضوع باید فارسی باشد؛ نام خارجی را به صورت رایج فارسی بنویس.');
 const sizeRaw=input['اندازه']===undefined?String(topic?7:15):digits(input['اندازه']).replace(/\s+/g,'');
 const size=/^7(?:[×xX*]7)?$/.test(sizeRaw)?7:/^15(?:[×xX*]15)?$/.test(sizeRaw)?15:0;
 if(!size)throw Error('اندازه فعلاً فقط ۷×۷ یا ۱۵×۱۵ است.');
 const count=whole(input['تعداد'],1,1,25),share=whole(input['حداقل سهم موضوع'],topic?70:0,0,100,true);
 if(!topic&&share>0)throw Error('برای سهم موضوعی، موضوع لازم است.');
 const difficulty=string(input['دشواری'],'متوسط',30);if(!Object.hasOwn(levels,difficulty))throw Error('دشواری باید آسان، متوسط یا سخت باشد.');
 const destination=string(input['مقصد'],'پیش‌نویس',40);if(!destinations.includes(destination))throw Error('مقصد سفارش معتبر نیست؛ انتشار خودکار مجاز نیست.');
 const bankMode=string(input['وضعیت بانک'],'پیش‌نویس',40);if(!['پیش‌نویس','فقط تأییدشده'].includes(bankMode))throw Error('وضعیت بانک معتبر نیست.');
 return {schema:input.schema,id,language:'fa',direction:'rtl',request:string(input['درخواست'],'',4000),topic,size,count,minTopicShare:share/100,
  difficulty,audience:string(input['مخاطب'],'عموم مخاطبان فارسی‌زبان',300),clueStyle:string(input['سبک سرنخ'],'روان، خلاقانه و متناسب با مخاطب',500),destination,
  mode:bankMode==='فقط تأییدشده'?'approved':'draft',experienceProfile:levels[difficulty][1],difficultyPreference:levels[difficulty][0]};
}
function verifySnapshot(envelope,{allowFixture=false}={}){
 if(!envelope||!envelope.payload||typeof envelope.sha256!=='string'||!/^[a-f0-9]{64}$/.test(envelope.sha256))throw Error('فایل نسخه بانک یا اثرانگشت آن ناقص است.');
 const sha=digest(envelope.payload);
 if(!timingSafeEqual(Buffer.from(sha,'hex'),Buffer.from(envelope.sha256,'hex')))throw Error('اثر انگشت فایل بانک تطبیق ندارد.');
 return Snapshot.validate(envelope.payload,{allowFixture});
}
function runOrder(input,envelope,execution={}){
 const order=normalizeOrder(input),bank=verifySnapshot(envelope,{allowFixture:execution.allowFixture===true});
 const options={mode:order.mode,size:order.size,count:order.count,topic:order.topic,minTopicShare:order.minTopicShare,difficulty:order.difficultyPreference,experienceProfile:order.experienceProfile,
  seed:parseInt(digest({order,sha:envelope.sha256}).slice(0,8),16),archiveMasks:bank.archive.items.filter(x=>x.mask.length===order.size).map(x=>x.mask)};
 for(const name of ['masks','totalMs','perMaskMs','maxMasks','limitNodes'])if(execution[name]!==undefined)options[name]=execution[name];
 const topicalByLength={},allByLength={};
 const topical=new Set(),usable=new Set();
 for(const input of bank.entries){
  const item=Core.classifyRecord(input,{minLength:3,maxLength:order.size}),r=item.record;
  if(item.status!=='approved'&&!(order.mode==='draft'&&item.status==='candidate'))continue;
  if(!usable.has(r.answer)){usable.add(r.answer);allByLength[r.length]=(allByLength[r.length]||0)+1;}
  if(order.topic&&r.topics.includes(order.topic)&&!topical.has(r.answer)){topical.add(r.answer);topicalByLength[r.length]=(topicalByLength[r.length]||0)+1;}
 }
 const report={schema:'jadval-order-result-v1',order,bank:{source:bank.source,generation:bank.generation,capturedAt:bank.capturedAt,count:bank.count,sha256:envelope.sha256,liveVerified:false},archive:{scope:bank.archive.scope,status:bank.archive.status,capturedAt:bank.archive.capturedAt,documentCount:bank.archive.documentCount,skipped:bank.archive.skipped,comparedMasks:options.archiveMasks.length,printArchiveChecked:false},
  preflight:{usableAnswers:usable.size,topicalAnswers:topical.size,allByLength,topicalByLength},
  review:{required:true,checks:['ارتباط معنایی موضوع','مناسب بودن برای مخاطب','درستی فارسی و رسم‌الخط','کیفیت و حقوق سرنخ‌ها','تطبیق نسخه بانک و آرشیو در زمان انتشار'],audienceAndStyleEnforced:false,difficultyGuaranteed:false},
  publishable:false};
 if(!usable.size||order.minTopicShare>0&&!topical.size)return {...report,status:'blocked',reason:!usable.size?'empty-bank-pool':'missing-topic-tags',generated:0,results:[]};
 const result=Generator.generate(bank.entries,options);
 return {...report,status:result.status,generated:result.generated,requested:result.requested,results:result.results,reports:result.reports};
}
module.exports=Object.freeze({normalizeOrder,verifySnapshot,runOrder,digest});