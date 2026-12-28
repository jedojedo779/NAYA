import React, { useEffect, useMemo, useState } from 'react'
import {
  ShieldAlert, ShieldCheck, Search, ScrollText, LogOut, UserCog, ArrowRight, Info, Lock,
} from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { auth } from '../../lib/auth'
import { db } from '../../lib/db'
import { Btn, Card, Badge, Field, Input, Loading, Toast, Select } from '../../components/ui'
import { C, DEFAULT_SETTINGS, loadSettings, saveSettings, fmtDate } from '../../hooks/data'

const SWITCHES = [
  {
    k: 'finGiftSpend',
    ar: 'إرسال الهدايا وخصم الكوينز',
    en: 'Sending gifts and charging coins',
    whyAr: 'الخصم يجري من جهاز المستخدم لأن المنصة لا تتيح دالة خادم. إيقافه يمنع الإرسال من التطبيق كله.',
    whyEn: 'The charge runs on the user device because the platform offers no server function. Off blocks sending app-wide.',
  },
  {
    k: 'finTopupApprove',
    ar: 'اعتماد طلبات الشحن وإضافة الكوينز',
    en: 'Approving top-ups and adding coins',
    whyAr: 'الاعتماد يضيف رصيدًا. إيقافه يجمد كل اعتماد جديد ويُبقي الطلبات في الانتظار.',
    whyEn: 'Approval adds balance. Off freezes every new approval and leaves requests pending.',
  },
  {
    k: 'finWithdrawApprove',
    ar: 'اعتماد تحويلات أرباح المضيفين',
    en: 'Approving host earnings conversions',
    whyAr: 'الاعتماد يحرّك مالًا حقيقيًا للخارج. إيقافه يوقف القرار ويُبقي الطلبات معلّقة.',
    whyEn: 'Approval moves real money out. Off stops the decision and leaves requests pending.',
  },
]

export default function SecurityAdmin({ access, profile, onNavigate }) {
  const { t, lang } = useLang()
  const L = (ar, en) => (lang === 'ar' ? ar : en)
  const owner = !!access?.owner
  const user = auth.getCurrentUser()

  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const [logs, setLogs] = useState(null)
  const [logErr, setLogErr] = useState('')
  const [q, setQ] = useState('')
  const [action, setAction] = useState('all')

  useEffect(() => {
    loadSettings()
      .then((s) => setForm({ ...DEFAULT_SETTINGS, ...(s || {}) }))
      .catch(() => setForm({ ...DEFAULT_SETTINGS }))
  }, [])

  const loadLogs = async () => {
    setLogErr('')
    try {
      const rows = await db.selectShared(C.audit, {}, { limit: 300, order: '-createdAt' })
      setLogs(rows || [])
    } catch (e) {
      const detail = String(e?.message || e?.details || e?.hint || 'تعذر قراءة سجل الإدارة')
      setLogErr(`${t('loadFailed')}: ${detail}`)
      setLogs([])
    }
  }
  useEffect(() => { loadLogs() }, [])

  const actions = useMemo(() => {
    const set = new Set((logs || []).map((r) => String(r.action || '')).filter(Boolean))
    return ['all', ...Array.from(set).sort()]
  }, [logs])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (logs || []).filter((r) => {
      if (action !== 'all' && r.action !== action) return false
      if (!needle) return true
      return `${r.action || ''} ${r.details || ''} ${r.actorEmail || ''}`.toLowerCase().includes(needle)
    })
  }, [logs, q, action])

  const toggle = (k) => setForm((f) => ({ ...f, [k]: f[k] === false }))

  const saveSwitches = async () => {
    setBusy(true)
    try {
      await saveSettings(
        { finGiftSpend: form.finGiftSpend !== false, finTopupApprove: form.finTopupApprove !== false, finWithdrawApprove: form.finWithdrawApprove !== false },
        profile,
      )
      setToast(L('تم حفظ مفاتيح العمليات المالية', 'Financial switches saved'))
    } catch { setToast(L('تعذّر الحفظ', 'Could not save')) }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold text-white">{L('الأمان وسجل الإدارة', 'Security and admin log')}</h2>
        <p className="text-[11px] text-slate-400 mt-1">{L('حالة حساب المالك، ومفاتيح العمليات المالية، وكل إجراء إداري مسجّل.', "The owner's account state, the financial switches, and every logged admin action.")}</p>
      </div>

      {/* Owner account — what the platform owns versus what the app can change */}
      <Card className="border-amber-400/25">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 grid place-items-center shrink-0">
            <UserCog size={18} className="text-amber-300" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-white">{L('حساب المالك الرئيسي', 'Primary owner account')}</p>
              <Badge tone="gold">{L('صلاحيات كاملة', 'Full powers')}</Badge>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 break-all" dir="ltr">{user?.email || '—'}</p>
            <div className="mt-2.5 grid sm:grid-cols-2 gap-1.5 text-[11px] text-slate-400">
              <p className="flex items-start gap-1.5"><Lock size={11} className="mt-0.5 text-emerald-300 shrink-0" /> {L('البريد وكلمة المرور والمصادقة الثنائية والجلسات: تُدار من نافذة الحساب في المنصة، والتطبيق لا يستطيع قراءتها أو تعديلها.', "Email, password, two-factor and sessions are managed by the platform's account sheet; the app cannot read or change them.")}</p>
              <p className="flex items-start gap-1.5"><ShieldCheck size={11} className="mt-0.5 text-emerald-300 shrink-0" /> {L('لا توجد هنا أزرار وهمية لتغيير البريد أو كلمة المرور — لأن التغيير الحقيقي لا يقع من كود التطبيق.', "There are no fake buttons here to change the email or password, because that change does not happen from app code.")}</p>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <Btn variant="soft" className="!min-h-[38px] !text-xs" onClick={() => auth.signIn()}>
                <LogOut size={13} /> {L('فتح نافذة الحساب (خروج / حذف الحساب)', 'Open the account sheet (sign out / delete)')}
              </Btn>
              {onNavigate ? (
                <Btn variant="soft" className="!min-h-[38px] !text-xs" onClick={() => onNavigate('team')}>
                  <UserCog size={13} /> {L('مسؤول بديل للطوارئ', 'Emergency backup admin')}
                  <ArrowRight size={12} className="rtl:rotate-180" />
                </Btn>
              ) : null}
            </div>
          </div>
        </div>
      </Card>

      {/* Financial kill switches */}
      <Card>
        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
          <ShieldAlert size={14} className="text-rose-300" /> {L('مفاتيح العمليات المالية', 'Financial operation switches')}
        </h3>
        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
          {L('هذه العمليات تُنفَّذ من جهاز المستخدم لأن المنصة لا توفّر دالة خادم موثوقة. المفتاح يوقفها في التطبيق فورًا دون حذف أي رصيد أو سجل أو طلب قائم.', 'These run on the user device because the platform has no trusted server function. A switch stops them in the app at once without deleting any balance, record or pending request.')}
          <br />
          <strong className="text-slate-300">
            {L('المفاتيح مفعّلة الآن لأن التطبيق منشور ويستخدمه ناس فعليًا — إيقاف أي مفتاح بنقرة واحدة، ولن يُحذف شيء.', 'The switches are ON right now because the app is published and in use — turning one off is a single tap and deletes nothing.')}
          </strong>
        </p>
        {!form ? <Loading label={t('loading')} /> : (
          <div className="mt-3 space-y-2">
            {SWITCHES.map((s) => {
              const on = form[s.k] !== false
              return (
                <div key={s.k} className="rounded-xl border border-white/10 bg-[#0b0e18] p-3">
                  <button
                    disabled={!owner}
                    onClick={() => toggle(s.k)}
                    className="w-full flex items-center justify-between gap-3 min-h-[44px] disabled:opacity-60"
                  >
                    <span className="text-start">
                      <span className="block text-[12px] font-semibold text-slate-100">{L(s.ar, s.en)}</span>
                      <span className="block text-[10px] text-slate-500 mt-0.5">{L(s.whyAr, s.whyEn)}</span>
                    </span>
                    <span className={`shrink-0 rounded-full p-0.5 transition ${on ? 'bg-emerald-500' : 'bg-rose-500/70'}`} style={{ width: 40, height: 22 }}>
                      <span className={`block rounded-full bg-white transition ${on ? 'translate-x-[18px]' : ''}`} style={{ width: 18, height: 18 }} />
                    </span>
                  </button>
                  <p className={`text-[10px] mt-1 ${on ? 'text-emerald-300/80' : 'text-rose-300'}`}>
                    {on ? L('مفعّل', 'Enabled') : L('متوقف — العملية محظورة الآن في التطبيق', 'Off — the operation is blocked in the app now')}
                  </p>
                </div>
              )
            })}
            {owner ? (
              <Btn variant="gold" onClick={saveSwitches} loading={busy} className="!min-h-[40px] !text-xs">
                {L('حفظ المفاتيح', 'Save switches')}
              </Btn>
            ) : (
              <p className="text-[11px] text-amber-200/80">{L('التعديل متاح للمالك فقط.', 'Only the owner can change these.')}</p>
            )}
            <p className="text-[10px] text-slate-500 flex items-start gap-1 leading-relaxed">
              <Info size={10} className="mt-0.5 shrink-0" />
              {L('الحماية الكاملة (منع الكتابة المباشرة على المحفظة والسجل) لا يمكن فرضها من هنا — تحتاج خادمًا مستقلًا. التفاصيل في قسم النسخ الاحتياطي والانتقال.', 'Full protection — blocking direct writes to wallets and the ledger — cannot be enforced from here; it needs your own server. See the migration section.')}
            </p>
          </div>
        )}
      </Card>

      {/* Audit log */}
      <Card>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
            <ScrollText size={14} className="text-amber-300" /> {L('سجل الإجراءات الإدارية', 'Admin action log')}
          </h3>
          <button onClick={loadLogs} className="rounded-xl bg-white/5 px-3 py-2 text-[11px] text-slate-300 min-h-[36px]">{t('retry')}</button>
        </div>
        <div className="grid sm:grid-cols-[1fr_auto] gap-2 mt-3">
          <div className="relative">
            <Search size={13} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={L('ابحث في السجل بالمنفذ أو التفاصيل…', 'Search the log by actor or details…')}
              className="w-full rounded-xl bg-[#120d22] border border-white/10 ps-8 pe-3 py-2 text-[12px] text-white placeholder:text-slate-500 outline-none focus:border-amber-400/50 min-h-[42px]"
            />
          </div>
          <Select value={action} onChange={(e) => setAction(e.target.value)} className="!min-h-[42px] !py-2 !text-[12px]">
            {actions.map((a) => <option key={a} value={a}>{a === 'all' ? L('كل الإجراءات', 'All actions') : a}</option>)}
          </Select>
        </div>

        {logErr ? (
          <p className="text-[12px] text-rose-200 mt-3">{logErr}</p>
        ) : logs === null ? <Loading label={t('loading')} /> : shown.length === 0 ? (
          <p className="text-[12px] text-slate-500 mt-3">{L('لا توجد إجراءات مطابقة.', 'No matching actions.')}</p>
        ) : (
          <div className="mt-3 grid gap-1.5 max-h-[52vh] overflow-y-auto">
            {shown.map((r) => (
              <div key={r.id} className="rounded-xl bg-[#0b0e18] border border-white/5 px-3 py-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-amber-200">{r.action}</span>
                  <span className="text-[10px] text-slate-500" dir="ltr">{r.actorEmail || '—'}</span>
                  <span className="text-[10px] text-slate-600 ms-auto">{fmtDate(r.createdAt, lang)}</span>
                </div>
                <p className="text-[10px] text-slate-400 break-all mt-1 whitespace-pre-wrap" dir="ltr">{typeof r.details === 'string' ? r.details : JSON.stringify(r.details ?? {}, null, 2)}</p>
              </div>
            ))}
          </div>
        )}
        <p className="text-[10px] text-slate-500 mt-2">{L('السجل غير قابل للتعديل أو الحذف من التطبيق، ويحفظ القيم قبل وبعد كل تغيير.', 'The log cannot be edited or deleted from the app and keeps before/after values for each change.')}</p>
      </Card>

      <Toast message={toast} />
    </div>
  )
}
