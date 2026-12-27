# NAYA — مخطط البيانات والانتقال إلى خادم مستقل

هذا الملف وصف تقني لحالة التطبيق الحالية، وما يلزم لنقله إلى استضافة مستقلة.
كل ما هنا مأخوذ من الكود ومن بيانات التطبيق الفعلية. لا يحتوي أي سر أو مفتاح.

---

## 1. المبدأ الذي يجب أن يبدأ منه النقل

التطبيق اليوم واجهة تعمل من جهاز المستخدم فقط. **لا يوجد خادم تطبيقي**، ولا دوال
تُنفَّذ على الخادم، ولا مفاتيح خاصة. كل قرار أمني (رصيد، صلاحية، أرباح) يُتخذ في
جهاز المستخدم. لذلك أول خطوة في أي نقل هي نقل تلك القرارات إلى الخادم، وليس نقل
البيانات فقط.

---

## 2. المجموعات والحقول والعلاقات

المفتاح الأساسي لصف المستخدم هو **معرّف المستخدم نفسه** أينما أمكن، وهذا ما يجعل
العلاقات تبقى سليمة عند النقل.

| المجموعة | المفتاح | حقول مهمة | العلاقة |
|---|---|---|---|
| `profiles` | = معرّف المستخدم | displayName, username, age, country, avatarUrl, showOnline, allowCalls, allowMessages, showGifts, suspended | جذر كل العلاقات |
| `wallets` | = معرّف المستخدم | balance (كوينز مشتراة), earnings (أرباح مضيف) | 1←1 مع profiles |
| `ledger` | تلقائي | userId, kind, amount, balanceAfter, note, refId, actorId | userId ← profiles |
| `gift_transactions` | تلقائي | fromId, toId, giftId, price, nameAr/En, icon, hostShare, platformShare | fromId/toId ← profiles، giftId ← gifts |
| `gift_wall` | تلقائي | toId, giftId, icon (بلا هوية مرسل، بلا سعر) | toId ← profiles، مشتق من gift_transactions |
| `calls` | تلقائي | callerId, calleeId, type='video', rate, status, startedAt, endedAt, durationSec, billedMinutes, coinsSpent, hostEarnings, platformFee, settlementState | callerId/calleeId ← profiles |
| `call_signals` | `<callId>--<role>` | callId, fromId, toId, offer{type,sdp,session}, answer{sdp,session,offer}, cands[] | callId ← calls |
| `host_profiles` | = معرّف المستخدم | priceVideo, available, suspended, approvedAt, rating | 1←1 مع profiles |
| `host_applications` | = معرّف المستخدم | status(pending/approved/rejected/info), fullName, country, age, idNumber, payoutMethod, payoutAccount, adminNote, reviewedAt, decidedBy | userId ← profiles |
| `withdrawal_requests` | تلقائي | hostId, amount, status, refunded, paymentRef, decidedBy, paidBy | hostId ← host_profiles |
| `payments` | `pay-<userId>-<key>` | userId, packageId, coins, price, currency, method, reference, status, confirmedAt | userId ← profiles |
| `payment_methods` | تلقائي | nameAr/En, account, holder, logo, detailAr/En, order, hidden | بيانات مالك عامة |
| `coin_packages` | تلقائي | coins, price, bonus, order, hidden, currency | عامة |
| `gifts` / `gift_categories` | تلقائي | icon, image, nameAr/En, price, order, hidden, category | category ← gift_categories |
| `platform_settings` | صف واحد | coinPrice, hostShare, platformShare, currency, minTopup, maxTopup, minWithdrawal, videoRate | صف إعدادات وحيد |
| `notifications` | تلقائي | userId, type, titleAr/En, bodyAr/En, link, read | userId ← profiles |
| `chat_reads` | تلقائي | userId, channelId, lastReadAt | userId ← profiles |
| `reports` | تلقائي | reporterId, targetId, reason, status | reporterId ← profiles |
| `support_tickets` | تلقائي | userId, subject, body, status, reply | userId ← profiles |
| `admin_audit_logs` | تلقائي | actorId, actorEmail, action, details | actorId ← profiles |
| `profile_flags` | تلقائي | userId, suspended, updatedBy, changedAt | userId ← profiles |

ملاحظة: `messages` **ليست مجموعة في قاعدة التطبيق** — المحادثات والرسائل تعيش في
خدمة المراسلة الخاصة بالمنصة ولها تخزينها ومخططها المستقل.

---

## 3. الصلاحيات كما هي مفروضة اليوم

| المجموعة | إنشاء | تعديل | حذف |
|---|---|---|---|
| profiles | أي مسجّل | صاحبه (حقول محددة) / المالك (suspended) | — |
| wallets | أي مسجّل | أي مسجّل — الحقول: balance, earnings — **بحد أدنى صفر** | المالك |
| ledger | أي مسجّل | **لا شيء** | **لا شيء** |
| gift_transactions | مسجّل، fromId = نفسه | لا شيء | لا شيء |
| gift_wall | مسجّل | لا شيء | منشئ الصف أو المستلِف |
| calls | مسجّل، callerId = نفسه، status='ringing' | طرفا المكالمة فقط | لا شيء |
| call_signals | مسجّل، fromId = نفسه | منشئ الصف | منشئ الصف |
| host_profiles | المالك | المالك | المالك |
| host_applications | مسجّل، userId = نفسه | صاحبه إلى 'pending' فقط / المالك | — |
| withdrawal_requests | المالك + دور المضيف، hostId = نفسه | المالك | لا شيء |
| payments | مسجّل، userId = نفسه | المالك | — |
| payment_methods, coin_packages, gifts, gift_categories, platform_settings | المالك | المالك | المالك |
| chat_reads | مسجّل، userId = نفسه | منشئ الصف | منشئ الصف |
| reports / support_tickets | مسجّل | المالك (الحالة والرد) | — |
| admin_audit_logs | المالك | — | — |

المجموعات المالية الأساسية (`ledger`, `wallets`, `payments`, `calls`,
`withdrawal_requests`, `gift_transactions`) تُسجَّل تاريخها: من كتب، ومتى، والقيم
قبل وبعد. **التاريخ دليل، وليس منعًا.**

---

## 4. العمليات المالية وقواعدها ومفاتيح منع التكرار

1. **إرسال هدية** — كتابة واحدة: صف الهدية + خصم الرصيد + قيد السجل.
   مفتاح المنع: معرّف إرسال مشتق في الواجهة؛ صف الهدية يُكتب بمعرّف ثابت فلا تتكرر
   الهدية. الخصم مشروط على الخادم بـ `balance >= price`.
2. **اعتماد شحن** — يُعالج فقط الصف الذي حالته `pending`، ثم يُجمَّد بعد
   `confirmed/failed`. مفتاح المنع: `id = pay-<userId>-<submissionKey>` و`reference`
   فريد لكل حساب.
3. **أرباح مكالمة** — التسوية تحدث فقط للجهاز الذي يفوز بانتقال
   `active → completed` (مقارنة وتغيير)، ثم تخصم وتضيف. لا خصم مزدوج.
4. **طلب تحويل أرباح** — حجز وخصم من `earnings` في عملية واحدة، مع `expect` على
   الرصيد؛ الرفض يعيد المبلغ مرة واحدة فقط بشرط `refunded = false`.

**مفتاح منع التكرار المطلوب على الخادم المستقل:** عمود `op_key` فريد في جدول
الحركات (`call:<id>`، `gift:<id>`، `topup:<paymentId>`، `withdraw:<id>`) وإدراجه
برقم واحد (UNIQUE) — هذا يحوّل منع التكرار من «حسن نية الكود» إلى قيد قاعدة بيانات.

---

## 5. مسارات الملفات

- صور الملفات الشخصية: `profiles.avatarUrl` (رابط كامل) + `avatarId` (صورة مولّدة).
- صور الهدايا / GIF: `gifts.image` و`gifts.icon` — الـ icon قد يكون إيموجي.
- شعارات وسائل الدفع: `payment_methods.logo`.
- كلها روابط كاملة. عند النقل: نزّل الكائنات من الروابط إلى مخزنك، واستبدل القيمة
  في العمود بنفس المسار الجديد — الحقول روابط نصية فلا تحتاج تغيير بنية.

---

## 6. المصادقة والجلسات والإشعارات

- الحساب والجلسة يديرهما مزوّد الهوية في المنصة (بريد + كلمة مرور، أو Google/Apple).
  **لا يمكن تصدير كلمات المرور ولا رموز الجلسات** — ولا يجب.
- ما يمكن تصديره: معرّف المستخدم، البريد (إن وُجد)، وكل صفوفه المرتبطة به.
- خطة الانتقال الآمنة (بلا فقدان شيء): أنشئ في الجدول الجديد نفس معرّفات المستخدمين
  مع عمود `password_hash` فارغ، ثم أرسل لكل مستخدم رابط تعيين كلمة مرور (رمز لمرة
  واحدة ينتهي بعد ساعة). عند تعيينها يُربط الحساب القديم بكل صفوفه لأن المعرّف لم
  يتغيّر — الملف الشخصي والرصيد والرسائل والأرباح تبقى كما هي.
- الإشعارات: بديلها FCM (أندرويد) وAPNs (iOS) أو Web Push. الجدول `notifications`
  يبقى كما هو ويصبح إرساله من الخادم.

---

## 7. ما لا تستطيع المنصة فرضه (يجب أن يُغلق على خادمك)

1. **تعديل الرصيد مباشرة**: صفوف `wallets` تُكتب من جهاز المستخدم. المستخدم يستطيع
   ضبط `balance`/`earnings` لأي قيمة غير سالبة. لا توجد دوال خادم موثوقة.
2. **قيد السجل المالي**: يُنشأ من جهاز المستخدم بقيمة يختارها؛ لا يمكن تعديله أو
   حذفه، لكن قيمته الأولى غير موثوقة.
3. **مدة المكالمة والمبالغ**: كلها محسوبة في المتصفح وتُكتب منه.
4. **منع الرسائل والحظر**: خدمة المراسلة لا تقبل شرطًا يعتمد على صف آخر (إعداد
   المستلم أو صف حظر). المنع في الكود فقط.
5. **قراءة إشارات مكالمة غيرك**: مفروضة بمستوى رؤية الصف (`user:<peerId>`) — وهذا
   ما أستطيع تأكيده من الكود، لا من اختبار بحسابين.

**البدائل على الخادم المستقل:** PostgreSQL + RLS، ودوال `SECURITY DEFINER` تُنفِّذ
الإضافة/الخصم، وقيود `CHECK (balance >= 0)` وUNIQUE على مفتاح العملية، وجلسات JWT،
وWebSocket للإشارات، وتخزين S3/MinIO.

---

## 8. مجاني مقابل مدفوع

**مجاني:** PostgreSQL / Supabase (طبقة مجانية)، MinIO للتخزين، Coturn مستضاف ذاتيًا،
Node + `ws` للإشارات، STUN عام (Google/Cloudflare)، Web Crypto، Vercel/Render
(Hobby), GitHub Actions.

**مدفوع عند الحاجة فقط:** خادم TURN تجاري (بديل: Coturn على جهازك — بتكلفة صيانة
بدل فاتورة)، نطاق خاص، وقاعدة بيانات تتجاوز الطبقة المجانية، ورسوم بوابة دفع إن
أردت شحنًا تلقائيًا (اليوم الشحن يدوي بمراجعة المالك، فلا حاجة لبوابة).

---

## 9. خطوات النقل (بالترتيب)

1. تصدير كل مجموعة إلى JSON/CSV (يُتاح من لوحة التطبيق › Operate › Data على خطة
   Starter فأعلى — وحاليًا الحساب على المجانية فالتصدير مقفل).
2. إنشاء المخطط في PostgreSQL من الجدول في القسم 2، مع نفس معرّفات المستخدمين.
3. استيراد الصفوف، ثم التحقق: لكل `userId` في `wallets`/`ledger` يجب أن يوجد صف
   `profiles`، ومجموع `amount` في `ledger` لكل مستخدم يجب أن يساوي رصيده.
4. تشغيل بوابات الأمان على الخادم قبل فتح التطبيق: منع الكتابة المباشرة على
   `wallets` و`ledger`، وكل تعديل رصيد عبر دالة واحدة بمفتاح عملية فريد.
5. نقل الروابط (الصور/الشعارات) إلى مخزنك وتحديث الأعمدة.
6. تعيين كلمات المرور بالرابط الآمن في القسم 6.
7. اختبار استعادة نسخة كاملة في قاعدة منفصلة قبل لمس الإنتاج.

> هذه خطة، لا عمل مُنفَّذ. لم يُشغَّل التطبيق خارج المنصة، ولم تُختبر استعادة أي
> نسخة، فلا يجوز اعتبار المشروع مستقلًا قبل تنفيذ الخطوات أعلاه والتحقق منها.

---

## 10. فريق الإدارة والصلاحيات (جديد)

| المجموعة | المفتاح | حقول مهمة | العلاقة |
|---|---|---|---|
| `admin_team` | = معرّف المستخدم | userId, email, nameAr/En, roleKey, perms[], active, expiresAt, note, addedBy, lastSeenAt, serverRole | userId ← profiles |

- `perms` مصفوفة مفاتيح من كتالوج واحد (مستخدمون / مضيفون / هدايا / محفظة /
  محتوى / إعدادات). المفتاح يفتح قسمًا وأزراره في اللوحة.
- **مفروض على الخادم:** أسماء أدوار المنصة (`admin`, `finance`, `moderator`,
  `support`) الممنوحة داخل مجموعة التطبيق، وهي التي تسمح بالكتابة على
  `reports` و`support_tickets` و`gifts` و`gift_categories` و`host_applications`
  و`host_profiles` (حقل `suspended`) و`payments` (حالة الطلب) و
  `withdrawal_requests`، وعناصر محدودة من `platform_settings` (الإشعارات
  والخصوصية والدردشة فقط — لا أسعار ولا رسوم ولا مفاتيح مالية).
- **مفروض داخل اللوحة فقط:** المفاتيح الدقيقة (٢٩ مفتاحًا). الحماية الحقيقية
  تحتاج الخادم المستقل: الأدوار والسياسات هناك، حيث يُقرأ كل مفتاح في دالة
  الخادم لا في الواجهة.
- المالك (باني التطبيق) يحمل كل شيء دائمًا ولا يمكن تجاوزه أو تعديل صلاحياته من
  أي صف في `admin_team`. صلاحيات لا تُمنح لأي مساعد مذكورة في شاشة الفريق.

## 11. مفاتيح الإعدادات المضافة

`platform_settings` صار يحمل فوق القديم: appDescAr/En, defaultLang, timezone,
supportEmail, privacyUrl, termsUrl, requireEmailVerify, minPasswordLen,
allowEmailChange, sessionDays, minAge, requireAvatar, nameChangeDays,
allowBlocking, defaultShowOnline, defaultAllowMessages, defaultAllowCalls,
defaultShowGifts, guestsSeeProfiles, chatEnabled, readReceiptsOn,
typingIndicators, maxMsgLen, callsEnabled, callsMaintenance, ringTimeoutSec,
minCallMinutes, maxCallMinutes, videoQuality, giftsInCall, giftsInChat,
giftsInProfile, giftWallPublic, notifyCallsOn, notifyGiftsOn, notifyMessagesOn,
notifyPaymentsOn, maintenanceNoteAr/En, finGiftSpend, finTopupApprove,
finWithdrawApprove.

- **مربوطة بسلوك فعلي اليوم:** callsEnabled, callsMaintenance, giftsInCall,
  giftsInChat, videoRate, ringTimeoutSec, finGiftSpend, finTopupApprove,
  finWithdrawApprove, currencySymbol, coinPrice, hostShare, platformShare,
  minTopup, maxTopup, minWithdrawal, payoutRate, min/maxConvertCoins.
- **محفوظة كسياسة معلنة (لا يفرضها الخادم):** requireEmailVerify,
  allowEmailChange, sessionDays, requireAvatar, nameChangeDays,
  guestsSeeProfiles, minCallMinutes, maxCallMinutes — تحتاج خادمك.

## 12. مفاتيح إيقاف العمليات المالية

`finGiftSpend`, `finTopupApprove`, `finWithdrawApprove` — تقرأها مسارات الإرسال
والاعتماد نفسها. إيقافها يحجب العملية في التطبيق فورًا، ولا يحذف صفًا ولا يغيّر
رصيدًا. ليست بديلًا عن حماية الخادم: من ينادي واجهة البيانات مباشرة يتجاوزها.

## 13. التحقق قبل التحويل وخطة الرجوع

1. عدد الصفوف لكل مجموعة يجب أن يطابق التصدير تمامًا (شاشة «النسخ الاحتياطي
   والانتقال» في اللوحة تعرض الأعداد الحقيقية لكل مجموعة).
2. لكل `userId` في `wallets` و`ledger` يوجد صف `profiles`.
3. مجموع حركات `ledger` لكل مستخدم = رصيده في `wallets` (وإلا فالثغرة المعروفة
   في القسم 7 قد استُخدمت).
4. `gift_transactions` مقابل `gift_wall`: كل صف جدار له معاملة أصل.
5. عدد الرسائل لكل محادثة يجب أن يطابق ما يعرضه التطبيق قبل النقل.
6. **الرجوع:** لا يُحذف شيء من المنصة أثناء النقل. عند الفشل: أوقف النشر الجديد
   وأعد النطاق إلى رابط المنصة — البيانات والأرصدة كما كانت.
