# Clue Intelligence v2 — هوش سرنخ

مرحلهٔ چهارم توسعه، آفلاین و بدون فراخوانی API یا ارسال داده. شش سبک: definition (تعریف)، indirect (تداعی غیرمستقیم)، association (زنجیره تداعی)، popular-culture (فرهنگ عامه)، proverb (جای خالی ضرب‌المثل)، wordplay (بازی حروف).

```sh
node tools/clue_intelligence_v2.cjs prepare plan.json handoff.json
node tools/clue_intelligence_v2.cjs compose bank.json review.json cards.json
node tools/clue_intelligence_v2.cjs rank bank.json review-model.json proposals.json
```

prepare: بسته محلی برای نویسنده یا مدل، بدون ارسال. compose: از کارت‌های معنایی دارای شواهد و منابعِ ورودی، سرنخ ترکیب می‌کند؛ خود موتور حقایق، ضرب‌المثل یا منبع را اختراع نمی‌کند. کارت فیلدهای answer, category, license, sourceCitation یا sourceUrl, evidenceNote و فیلدهای اختیاری definition, indirect, associations[], culturalCue, proverb (با یک نشانگر {answer}), wordplay[{operation:'reverse',from:'...'}] دارد. بازی وارونه‌خوانی با تطابق واقعی حروف سنجیده می‌شود. rank: کنترل حضور پاسخ در سرنخ، طول، سبک، تکرار تقریبی با Jaccard سه‌حرفی، تنوع سبک و محدودیت تعداد گزینه‌ها (پیش‌فرض چهار برای هر پاسخ). سپس Clue Factory پالایش و ثبت پیش‌نویس می‌کند. امتیاز heuristic ساختاری است نه سنجش صحت، دشواری واقعی یا کیفیت انسانی. کنترل افشای پاسخ محافظه‌کارانه است و ممکن است تطابق تصادفی را نیز رد کند. مدل یا نویسنده خارجی می‌تواند پیشنهادهای خلاقانه مستقل تحویل دهد، اما اتصال خودکار API در این مرحله ندارد. همه خروجی‌ها نیازمند تأیید سردبیر و بررسی منابع‌اند. هیچ تغییر بانک یا انتشار خودکار انجام نمی‌شود. فایل‌های خصوصی را commit نکنید.
