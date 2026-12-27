import React, { useEffect, useState } from 'react'
import { Database, Download, Github, Server, FileJson, AlertTriangle, CheckCircle2, RefreshCw, Info } from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { db } from '../../lib/db'
import { Btn, Card, Badge, Loading } from '../../components/ui'

// Every collection the app reads or writes. Shown with its live row count so the
// owner can see exactly what an export has to cover — this screen is a map, not
// a backup, and it says so.
const COLLECTIONS = [
  ['profiles', 'الملفات الشخصية', 'Profiles'],
  ['wallets', 'المحافظ والأرصدة', 'Wallets and balances'],
  ['ledger', 'السجل المالي', 'Financial ledger'],
  ['calls', 'المكالمات', 'Calls'],
  ['call_signals', 'إشارات المكالمات (مؤقتة)', 'Call signals (transient)'],
  ['host_profiles', 'سجلات المضيفين', 'Host records'],
  ['host_applications', 'طلبات الاستضافة', 'Host applications'],
  ['withdrawal_requests', 'طلبات تحويل الأرباح', 'Conversion requests'],
  ['payments', 'طلبات الشحن', 'Top-up requests'],
  ['coin_packages', 'باقات الكوينز', 'Coin packages'],
  ['payment_methods', 'وسائل الشحن', 'Payment rails'],
  ['gifts', 'كتالوج الهدايا', 'Gift catalogue'],
  ['gift_categories', 'تصنيفات الهدايا', 'Gift categories'],
  ['gift_transactions', 'معاملات الهدايا', 'Gift transactions'],
  ['gift_wall', 'جدار الهدايا العام', 'Public gift wall'],
  ['platform_settings', 'الإعدادات', 'Settings'],
  ['notifications', 'الإشعارات', 'Notifications'],
  ['reports', 'البلاغات', 'Reports'],
  ['support_tickets', 'تذاكر الدعم', 'Support tickets'],
  ['blocks', 'قوائم الحظر', 'Block lists'],
  ['chat_reads', 'مواضع القراءة', 'Read positions'],
  ['profile_flags', 'أعلام إيقاف الحسابات', 'Suspension flags'],
  ['admin_team', 'فريق الإدارة', 'Admin team'],
  ['admin_audit_logs', 'سجل الإدارة', 'Admin log'],
]

const SERVICES = [
  {
    ar: 'قاعدة البيانات والسجلات ومستويات الرؤية',
    en: 'Database, records and visibility levels',
    free: 'PostgreSQL (Supabase / Neon free), RLS policies',
    paid: '—',
  },
  {
    ar: 'حسابات المستخدمين والجلسات',
    en: 'User accounts and sessions',
    free: 'Supabase Auth أو JWT + جدول مستخدمين',
    paid: '—',
  },
  {
    ar: 'الصلاحيات وقواعد الكتابة',
    en: 'Permissions and write rules',
    free: 'RLS + سياسات على الخادم (نفس ملف القواعد مرجعًا)',
    paid: '—',
  },
  {
    ar: 'العمليات المالية (خصم/إضافة/اعتماد)',
    en: 'Financial operations (charge, credit, approve)',
    free: 'دوال على الخادم في PostgreSQL (SECURITY DEFINER) + مفاتيح منع تكرار',
    paid: '—',
  },
  {
    ar: 'تخزين الصور والملفات',
    en: 'Image and file storage',
    free: 'Supabase Storage أو MinIO',
    paid: 'تخزين مُدار عند تجاوز الحد المجاني',
  },
  {
    ar: 'الرسائل اللحظية',
    en: 'Realtime messages',
    free: 'Supabase Realtime أو Node + WebSocket',
    paid: '—',
  },
  {
    ar: 'إشارات مكالمات الفيديو',
    en: 'Video call signalling',
    free: 'WebSocket + صفوف إشارة، وSTUN عام',
    paid: 'خادم TURN تجاري (أو Coturn على جهازك)',
  },
  {
    ar: 'الإشعارات',
    en: 'Notifications',
    free: 'Web Push (VAPID) + FCM',
    paid: '—',
  },
  {
    ar: 'المصادقة الثنائية وإدارة الجلسات',
    en: 'Two-factor authentication and session control',
    free: 'Supabase Auth (TOTP)',
    paid: '—',
  },
]

export default function MigrationCenter({ access }) {
  const { t, lang } = useLang()
  const L = (ar, en) => (lang === 'ar' ? ar : en)
  const [counts, setCounts] = useState(null)
  const [err, setErr] = useState('')

  const load = async () => {
    setErr('')
    setCounts(null)
    try {
      const entries = await Promise.all(
        COLLECTIONS.map(async ([name]) => {
          try {
            const n = await db.countShared(name)
            return [name, Number(n || 0)]
          } catch { return [name, -1] }
        }),
      )
      setCounts(Object.fromEntries(entries))
    } catch {
      setErr(t('loadFailed'))
    }
  }
  useEffect(() => { load() }, [])

  const total = Object.values(counts || {}).reduce((sum, n) => sum + (n > 0 ? n : 0), 0)

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <Database size={18} className="text-amber-300" /> {L('النسخ الاحتياطي والانتقال', 'Backup and migration')}
        </h2>
        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
          {L('هذه الشاشة خريطة لما يجب نقله وأين تُصدَّر النسخة من المنصة. ليست نسخة احتياطية بحد ذاتها، ولا تدّعي ذلك.', 'This screen maps what has to move and where the export lives. It is not a backup itself and does not claim to be one.')}
        </p>
      </div>

      <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-3 flex items-start gap-2">
        <AlertTriangle size={14} className="text-amber-300 mt-0.5 shrink-0" />
        <p className="text-[11px] text-amber-100 leading-relaxed">
          {L('التصدير الرسمي: تبويب التطبيق ← Operate ← Data لتصدير كل مجموعة CSV أو JSON، ونسخة الكود من تبويب التطبيق ← Developer. التصدير يبدأ من خطة Starter، ونسخة الكود من Pro أو Ultra — وحسابك الحالي على الخطة المجانية، فالخروج مقفول حتى ترقية الخطة أو حتى تزويدك بمخطط جاهز للنقل.', 'Official export: App tab → Operate → Data (CSV or JSON per collection); a code copy lives under App tab → Developer. Export starts at Starter and the code copy at Pro or Ultra — your account is on Free now, so the exit is closed until an upgrade.')}
        </p>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-white">{L('المجموعات وحجمها الحالي', 'Collections and their current size')}</h3>
          <div className="flex items-center gap-2">
            {counts ? <Badge tone="gold">{total} {L('صفًا', 'rows')}</Badge> : null}
            <button onClick={load} className="rounded-xl bg-white/5 px-2.5 py-2 text-[11px] text-slate-300 min-h-[36px]"><RefreshCw size={12} /></button>
          </div>
        </div>
        {err ? <p className="text-[12px] text-rose-200 mt-3">{err}</p> : !counts ? <Loading label={t('loading')} /> : (
          <div className="mt-3 grid sm:grid-cols-2 gap-1.5">
            {COLLECTIONS.map(([name, ar, en]) => {
              const n = counts[name]
              return (
                <div key={name} className="flex items-center justify-between gap-2 rounded-xl bg-[#0b0e18] border border-white/5 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-200 truncate">{L(ar, en)}</p>
                    <p className="text-[9px] text-slate-500 truncate" dir="ltr">{name}</p>
                  </div>
                  <span className={`text-[11px] font-bold shrink-0 ${n < 0 ? 'text-rose-300' : 'text-amber-200'}`} dir="ltr">
                    {n < 0 ? '—' : n}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
          {L('«—» تعني أن قراءة العدد فشلت الآن، وليس أن المجموعة فارغة. الأعداد محسوبة على الخادم ولا تُقصّ عند حد الصفحة.', '"—" means the count could not be read just now, not that the collection is empty. Counts are computed server-side and never truncated.')}
        </p>
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5"><Server size={14} className="text-amber-300" /> {L('الخدمات البديلة', 'Replacement services')}</h3>
        <p className="text-[11px] text-slate-400 mt-1">{L('لكل خدمة يستخدمها التطبيق اليوم بديل مستقل. ما هو مجاني وما يحتاج تكلفة مفصولان بوضوح.', 'Every service the app uses today has an independent replacement. Free and paid are kept apart.')}</p>
        <div className="mt-3 space-y-1.5">
          {SERVICES.map((s) => (
            <div key={s.en} className="rounded-xl bg-[#0b0e18] border border-white/5 px-3 py-2.5">
              <p className="text-[12px] text-slate-100">{L(s.ar, s.en)}</p>
              <div className="flex flex-wrap gap-2 mt-1.5">
                <Badge tone="green"><CheckCircle2 size={10} /> {s.free}</Badge>
                {s.paid !== '—' ? <Badge tone="rose">{L('تكلفة محتملة', 'Possible cost')}: {s.paid}</Badge> : null}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5"><Download size={14} className="text-amber-300" /> {L('خطوات النقل بالترتيب', 'Migration steps, in order')}</h3>
        <ol className="mt-2 space-y-1.5 text-[11px] text-slate-300 leading-relaxed list-decimal ps-5">
          <li>{L('صدّر كل مجموعة من Operate › Data بصيغة JSON (تحفظ الأنواع) وبصيغة CSV للمراجعة البشرية.', 'Export every collection from Operate → Data as JSON (keeps types) and CSV (for human review).')}</li>
          <li>{L('صدّر الملفات (صور الملفات الشخصية، صور الهدايا، شعارات وسائل الشحن) واحتفظ بمساراتها كما هي حتى تبقى العلاقات صحيحة.', 'Export the stored files (profile photos, gift images, rail logos) keeping their paths unchanged so the relations stay valid.')}</li>
          <li>{L('أنشئ المخطط على PostgreSQL: نفس أسماء المجموعات والحقول، ومعرّف المستخدم مفتاحًا أساسيًا حيثما كان كذلك اليوم.', 'Create the schema on PostgreSQL with the same collection and field names, using the user id as primary key where it is one today.')}</li>
          <li>{L('استورد الصفوف بنفس المعرّفات والتواريخ — لا تُولّد معرّفات جديدة، فهي ما يحفظ الأرصدة والرسائل والعلاقات.', 'Import the rows with the same ids and dates — never mint new ids; they are what preserves balances, messages and relations.')}</li>
          <li>{L('انقل العمليات المالية إلى دوال خادم بمفتاح عملية فريد، وأغلق الكتابة المباشرة على المحفظة والسجل — وهذا ما لا يمكن فعله داخل المنصة.', 'Move the financial operations into server functions with a unique operation key and close direct writes to wallets and the ledger — the part that cannot be done inside the platform.')}</li>
          <li>{L('أنشئ حسابات المستخدمين بنفس المعرّفات، ولا تستورد كلمات المرور: أرسل لكل مستخدم رابط تعيين كلمة مرور برمز لمرة واحدة، فيعود إلى ملفه ورصيده ومحادثاته.', 'Recreate the accounts with the same ids and never import passwords: send each user a one-time password-reset link so they return to their profile, balance and chats.')}</li>
          <li>{L('تحقق من السلامة قبل التحويل: عدد الصفوف لكل مجموعة، ومجموع الأرصدة، وعدد الهدايا وقيمتها، وعدد الرسائل لكل محادثة — يجب أن يطابق المصدر تمامًا.', 'Verify integrity before switching: row counts per collection, total balances, gift counts and values, and message counts per conversation must match the source exactly.')}</li>
          <li>{L('شغّل النسخة الجديدة على نطاق تجريبي وأجرِ مكالمة فيديو ورسالة وهدية واعتماد شحن واحدًا لكل منها، ثم حوّل النطاق.', 'Run the new build on a test domain and perform one video call, one message, one gift and one top-up approval, then switch the domain.')}</li>
          <li>{L('خطة الرجوع: أبقِ المنصة كما هي ولم تُحذف بياناتها؛ عند فشل النقل أوقف النطاق الجديد وأعد التحويل إلى رابط المنصة — البيانات هنا لم تُمس.', 'Rollback: keep the platform untouched — nothing here is deleted. If the move fails, stop the new deployment and point the domain back.')}</li>
        </ol>
        <div className="mt-3 flex items-start gap-1.5 text-[10px] text-slate-500 leading-relaxed">
          <Info size={10} className="mt-0.5 shrink-0" />
          {L('لا تُعتبر هذه الصفحة نسخة احتياطية، ولا يوجد في التطبيق زر تصدير كامل — لأن التصدير الحقيقي يقع من لوحة المنصة.', 'This page is not a backup, and the app has no full-export button — the real export happens from the platform dashboard.')}
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5"><FileJson size={14} className="text-amber-300" /> {L('ما يجب ألا يُرفع إلى GitHub أبدًا', 'What must never reach GitHub')}</h3>
        <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
          <li>• {L('مفاتيح الخدمات وكلمات المرور ورموز الجلسات.', 'Service keys, passwords and session tokens.')}</li>
          <li>• {L('ملف المتغيرات الحقيقي — استخدم ملف مثال فارغًا فقط.', 'The real environment file — ship an example file with empty values only.')}</li>
          <li>• {L('نسخة البيانات الحقيقية من ملفات التصدير.', 'Real exported data files.')}</li>
        </ul>
        <p className="text-[10px] text-slate-500 mt-2 flex items-start gap-1 leading-relaxed">
          <Github size={10} className="mt-0.5 shrink-0" />
          {L('إعداد المستودع وREADME وملف المتغيرات لا يمكن إنشاؤه من هنا؛ الكود الذي أكتبه يقع داخل مجلد التطبيق فقط.', 'The repository setup, README and environment file cannot be created from here; the code I write stays inside the app folder only.')}
        </p>
      </Card>
    </div>
  )
}
