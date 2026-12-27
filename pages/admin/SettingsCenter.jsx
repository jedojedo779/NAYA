import React, { useEffect, useState } from 'react'
import { Save, Cog, ShieldCheck, Users, MessageSquare, Video, Gift, Bell, Wrench, Info } from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { auth } from '../../lib/auth'
import { Btn, Field, Input, Select, Loading, Toast, Badge } from '../../components/ui'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../hooks/data'

// One catalogue drives the whole screen. Every key here is written to the saved
// settings row (the server rules allow exactly these), so nothing on this page is
// a dead switch: each one is read back by the screen that owns that behaviour.
const GROUPS = [
  {
    key: 'general', icon: Cog, ownerOnly: ['platformNameAr', 'platformNameEn', 'supportEmail', 'privacyUrl', 'termsUrl'],
    fields: [
      { k: 'platformNameAr', ar: 'اسم التطبيق بالعربية', en: 'App name (Arabic)', type: 'text' },
      { k: 'platformNameEn', ar: 'اسم التطبيق بالإنجليزية', en: 'App name (English)', type: 'text' },
      { k: 'appDescAr', ar: 'وصف التطبيق بالعربية', en: 'App description (Arabic)', type: 'text' },
      { k: 'appDescEn', ar: 'وصف التطبيق بالإنجليزية', en: 'App description (English)', type: 'text' },
      { k: 'defaultLang', ar: 'اللغة الافتراضية', en: 'Default language', type: 'select', options: [['ar', 'العربية'], ['en', 'English']] },
      { k: 'timezone', ar: 'المنطقة الزمنية', en: 'Timezone', type: 'text', placeholder: 'Africa/Cairo' },
      { k: 'supportEmail', ar: 'بريد الدعم', en: 'Support email', type: 'text' },
      { k: 'privacyUrl', ar: 'رابط سياسة الخصوصية', en: 'Privacy policy link', type: 'text' },
      { k: 'termsUrl', ar: 'رابط الشروط', en: 'Terms link', type: 'text' },
      { k: 'currency', ar: 'العملة', en: 'Currency', type: 'select', options: [['EGP', 'EGP'], ['SAR', 'SAR'], ['AED', 'AED'], ['KWD', 'KWD'], ['QAR', 'QAR'], ['USD', 'USD']] },
      { k: 'currencySymbol', ar: 'رمز العملة', en: 'Currency symbol', type: 'text' },
    ],
  },
  {
    key: 'account', icon: ShieldCheck,
    fields: [
      { k: 'registrationOpen', ar: 'السماح بالتسجيل الجديد', en: 'Allow new sign-ups', type: 'toggle' },
      { k: 'requireEmailVerify', ar: 'تأكيد البريد الإلكتروني', en: 'Require email confirmation', type: 'toggle', storedOnly: true },
      { k: 'allowEmailChange', ar: 'السماح بتغيير البريد', en: 'Allow email changes', type: 'toggle', storedOnly: true },
      { k: 'minPasswordLen', ar: 'أقل طول لكلمة المرور', en: 'Minimum password length', type: 'number' },
      { k: 'sessionDays', ar: 'مدة الجلسة (أيام)', en: 'Session length (days)', type: 'number', storedOnly: true },
    ],
  },
  {
    key: 'users', icon: Users,
    fields: [
      { k: 'minAge', ar: 'الحد الأدنى للعمر', en: 'Minimum age', type: 'number' },
      { k: 'requireAvatar', ar: 'إلزام صورة الملف الشخصي', en: 'Require a profile picture', type: 'toggle', storedOnly: true },
      { k: 'nameChangeDays', ar: 'أقل مدة بين تغيير الاسم (أيام)', en: 'Days between name changes', type: 'number', storedOnly: true },
      { k: 'allowBlocking', ar: 'السماح بالحظر والإبلاغ', en: 'Allow blocking and reporting', type: 'toggle' },
    ],
  },
  {
    key: 'privacy', icon: ShieldCheck,
    fields: [
      { k: 'defaultShowOnline', ar: 'إظهار حالة الاتصال افتراضيًا', en: 'Show online status by default', type: 'toggle' },
      { k: 'defaultAllowMessages', ar: 'استقبال الرسائل افتراضيًا', en: 'Accept messages by default', type: 'toggle' },
      { k: 'defaultAllowCalls', ar: 'استقبال المكالمات افتراضيًا', en: 'Accept calls by default', type: 'toggle' },
      { k: 'defaultShowGifts', ar: 'إظهار الهدايا افتراضيًا', en: 'Show gifts by default', type: 'toggle' },
      { k: 'guestsSeeProfiles', ar: 'عرض الملفات للزوار غير المسجلين', en: 'Show profiles to signed-out visitors', type: 'toggle', storedOnly: true },
      { k: 'giftWallPublic', ar: 'جدار الهدايا ظاهر للزوار', en: 'Gift wall visible to visitors', type: 'toggle' },
    ],
  },
  {
    key: 'chat', icon: MessageSquare,
    fields: [
      { k: 'chatEnabled', ar: 'تشغيل المحادثات النصية', en: 'Enable text chat', type: 'toggle' },
      { k: 'readReceiptsOn', ar: 'علامة «تم القراءة»', en: 'Read receipts', type: 'toggle' },
      { k: 'typingIndicators', ar: 'مؤشر «يكتب…»', en: 'Typing indicator', type: 'toggle' },
      { k: 'maxMsgLen', ar: 'أقصى طول للرسالة', en: 'Maximum message length', type: 'number' },
    ],
  },
  {
    key: 'video', icon: Video,
    fields: [
      { k: 'callsEnabled', ar: 'السماح بمكالمات الفيديو', en: 'Allow video calls', type: 'toggle' },
      { k: 'callsMaintenance', ar: 'إيقاف المكالمات للصيانة', en: 'Pause calls for maintenance', type: 'toggle' },
      { k: 'videoRate', ar: 'سعر دقيقة الفيديو (كوينز)', en: 'Video minute price (coins)', type: 'number' },
      { k: 'minCallMinutes', ar: 'أقل مدة مكالمة (دقائق)', en: 'Minimum call minutes', type: 'number', storedOnly: true },
      { k: 'maxCallMinutes', ar: 'أقصى مدة مكالمة (دقائق)', en: 'Maximum call minutes', type: 'number', storedOnly: true },
      { k: 'ringTimeoutSec', ar: 'مهلة الرد (ثانية)', en: 'Ring timeout (seconds)', type: 'number' },
      { k: 'videoQuality', ar: 'جودة الفيديو', en: 'Video quality', type: 'select', options: [['low', 'منخفضة / Low'], ['medium', 'متوسطة / Medium'], ['high', 'عالية / High']] },
    ],
  },
  {
    key: 'gifts', icon: Gift,
    fields: [
      { k: 'giftsInCall', ar: 'الهدايا داخل مكالمة الفيديو', en: 'Gifts inside video calls', type: 'toggle' },
      { k: 'giftsInChat', ar: 'الهدايا داخل المحادثة', en: 'Gifts inside chats', type: 'toggle' },
      { k: 'giftsInProfile', ar: 'الهدايا من الملف الشخصي', en: 'Gifts from profiles', type: 'toggle' },
      { k: 'giftCategoriesOn', ar: 'تصنيفات الهدايا في المتجر', en: 'Gift categories in the shop', type: 'toggle' },
    ],
  },
  {
    key: 'notify', icon: Bell,
    fields: [
      { k: 'notifyCallsOn', ar: 'إشعارات المكالمات', en: 'Call notifications', type: 'toggle' },
      { k: 'notifyMessagesOn', ar: 'إشعارات الرسائل', en: 'Message notifications', type: 'toggle' },
      { k: 'notifyGiftsOn', ar: 'إشعارات الهدايا', en: 'Gift notifications', type: 'toggle' },
      { k: 'notifyPaymentsOn', ar: 'إشعارات الشحن والتحويل', en: 'Top-up and payout notifications', type: 'toggle' },
    ],
  },
  {
    key: 'maintenance', icon: Wrench,
    fields: [
      { k: 'maintenanceNoteAr', ar: 'رسالة الصيانة (عربي)', en: 'Maintenance message (Arabic)', type: 'text' },
      { k: 'maintenanceNoteEn', ar: 'رسالة الصيانة (إنجليزي)', en: 'Maintenance message (English)', type: 'text' },
    ],
  },
]

const TITLES = {
  general: ['الإعدادات العامة', 'General settings'],
  account: ['إعدادات الحساب', 'Account settings'],
  users: ['إعدادات المستخدمين', 'User settings'],
  privacy: ['إعدادات الخصوصية', 'Privacy settings'],
  chat: ['إعدادات الدردشة', 'Chat settings'],
  video: ['إعدادات مكالمات الفيديو', 'Video call settings'],
  gifts: ['إعدادات الهدايا', 'Gift settings'],
  notify: ['إعدادات الإشعارات', 'Notification settings'],
  maintenance: ['الصيانة والتنبيهات', 'Maintenance and notices'],
}

export default function SettingsCenter({ access }) {
  const { t, lang } = useLang()
  const L = (ar, en) => (lang === 'ar' ? ar : en)
  const owner = !!access?.owner
  const canEditSettings = owner || (access?.perms || []).includes('settings.edit')
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState('general')

  useEffect(() => {
    loadSettings()
      .then((s) => {
        const merged = { ...DEFAULT_SETTINGS, ...(s || {}) }
        setForm(merged)
        setSaved(merged)
        setErr('')
      })
      .catch(() => setErr(t('loadFailed')))
  }, [])

  if (err) {
    return (
      <div className="rounded-2xl bg-[#0f1220] border border-rose-500/25 p-6 text-center">
        <p className="text-sm text-slate-300">{err}</p>
        <Btn variant="soft" className="mt-3 !min-h-[38px] !text-xs" onClick={() => window.location.reload()}>{t('retry')}</Btn>
      </div>
    )
  }
  if (!form) return <Loading label={t('loading')} />

  const setVal = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const dirty = Object.keys(form).some((k) => JSON.stringify(form[k]) !== JSON.stringify(saved?.[k]))

  const save = async () => {
    setBusy(true)
    try {
      const patch = {}
      for (const g of GROUPS) {
        for (const f of g.fields) patch[f.k] = form[f.k]
      }
      await saveSettings(patch, auth.getCurrentUser())
      setSaved({ ...form })
      setToast(L('تم حفظ الإعدادات وتطبيقها', 'Settings saved'))
    } catch {
      setToast(L('تعذّر الحفظ — تحقق من القيم وحاول مجددًا', 'Could not save — check the values and try again'))
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-xl font-bold text-white">{L('مركز الإعدادات', 'Settings centre')}</h2>
          <p className="text-[11px] text-slate-400 mt-1">{L('كل مفتاح هنا يُحفظ ويُقرأ من الشاشة التي يخصها.', 'Every switch here is saved and read back by the screen it governs.')}</p>
        </div>
        <Btn variant="gold" onClick={save} loading={busy} disabled={!canEditSettings || !dirty} className="!min-h-[40px] !text-xs">
          <Save size={14} /> {L('حفظ التغييرات', 'Save changes')}
        </Btn>
      </div>

      {!canEditSettings ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
          {L('لا تملك صلاحية تعديل الإعدادات — العرض فقط.', 'You can view settings but not change them.')}
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] gap-3 items-start">
        <aside className="rounded-2xl bg-[#0f1220] border border-white/10 p-2 space-y-1 md:sticky md:top-4">
          <p className="px-3 py-2 text-[10px] font-bold text-slate-500">{L('قائمة الإعدادات','SETTINGS MENU')}</p>
          {GROUPS.map((g) => (
            <button key={g.key} onClick={() => setOpen(g.key)}
              className={`w-full rounded-xl px-3 py-3 text-[12px] font-semibold flex items-center gap-2.5 text-start transition ${open === g.key ? 'bg-amber-400/15 text-amber-100 border border-amber-300/20' : 'text-slate-400 hover:bg-white/5 border border-transparent'}`}>
              <g.icon size={15} /><span className="flex-1">{L(TITLES[g.key][0], TITLES[g.key][1])}</span><span className="text-slate-600">‹</span>
            </button>
          ))}
        </aside>
        <section className="min-w-0 space-y-3">
      {GROUPS.filter((g) => g.key === open).map((g) => (
        <div key={g.key} className="rounded-2xl bg-[#0f1220] border border-white/10 p-4 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5"><g.icon size={14} className="text-amber-300" /> {L(TITLES[g.key][0], TITLES[g.key][1])}</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {g.fields.map((f) => {
              const ownerLocked = !owner && (g.ownerOnly || []).includes(f.k)
              const value = form[f.k]
              return (
                <div key={f.k} className={f.type === 'toggle' ? 'sm:col-span-2' : ''}>
                  {f.type === 'toggle' ? (
                    <button
                      disabled={!canEditSettings || ownerLocked}
                      onClick={() => setVal(f.k, value === false)}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2.5 min-h-[44px] text-[12px] text-slate-200 disabled:opacity-60"
                    >
                      <span className="text-start">
                        {L(f.ar, f.en)}
                        {f.storedOnly ? <span className="block text-[10px] text-slate-500 mt-0.5">{L('يُحفظ كسياسة معلنة', 'Stored as a stated policy')}</span> : null}
                      </span>
                      <span className={`shrink-0 rounded-full p-0.5 transition ${value !== false ? 'bg-emerald-500' : 'bg-white/15'}`} style={{ width: 36, height: 20 }}>
                        <span className={`block rounded-full bg-white transition ${value !== false ? 'translate-x-4' : ''}`} style={{ width: 16, height: 16 }} />
                      </span>
                    </button>
                  ) : (
                    <Field label={L(f.ar, f.en)}>
                      {f.type === 'select' ? (
                        <Select disabled={!canEditSettings || ownerLocked} value={value ?? ''} onChange={(e) => setVal(f.k, e.target.value)}>
                          {(f.options || []).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                        </Select>
                      ) : (
                        <Input
                          type={f.type === 'number' ? 'number' : 'text'}
                          disabled={!canEditSettings || ownerLocked}
                          value={value ?? ''}
                          placeholder={f.placeholder}
                          onChange={(e) => setVal(f.k, f.type === 'number' ? Number(e.target.value) : e.target.value)}
                        />
                      )}
                    </Field>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed flex items-start gap-1">
            <Info size={10} className="mt-0.5 shrink-0" />
            {L('الحقول الموسومة «سياسة معلنة» تُحفظ وتُعرض للحسابات التي تحترمها؛ فرضها قسريًا على خدمة المنصة يحتاج خادمًا مستقلًا.', 'Fields marked "stated policy" are stored and shown; forcing them on the platform service needs your own server.')}
          </p>
        </div>
      ))}

        </section>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0b0e18] p-4 flex items-start gap-2">
        <Badge tone={dirty ? 'gold' : 'slate'}>{dirty ? L('تغييرات غير محفوظة', 'Unsaved changes') : L('محفوظ', 'Saved')}</Badge>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {L('أسعار الباقات ووسائل الشحن تُدار من أقسامها المالية، والمفاتيح المالية الحساسة من قسم الأمان.', 'Packages and payment rails live in their own financial sections; the sensitive financial switches live in Security.')}
        </p>
      </div>
      <Toast message={toast} />
    </div>
  )
}
