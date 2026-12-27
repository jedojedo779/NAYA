import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, UserPlus, Trash2, PauseCircle, PlayCircle, KeyRound, AlertTriangle, Clock, Search } from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { auth } from '../../lib/auth'
import { Avatar, Btn, Card, Badge, Field, Input, Select, Loading, Toast, Modal } from '../../components/ui'
import {
  PERM_GROUPS, ROLE_PRESETS, OWNER_ONLY, ALL_PERMS,
  loadTeam, addAssistant, updateAssistant, removeAssistant,
} from '../../hooks/adminTeam'
import { fmtDate } from '../../hooks/data'

export default function TeamAdmin({ access }) {
  const { t, lang } = useLang()
  const L = (ar, en) => (lang === 'ar' ? ar : en)
  const owner = !!access?.owner
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const [toast, setToast] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ email: '', roleKey: 'moderator', days: 0, nameAr: '', nameEn: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [editId, setEditId] = useState(null)
  const [q, setQ] = useState('')

  const reload = async () => {
    setErr('')
    try {
      const list = await loadTeam()
      setRows(list)
    } catch {
      setErr(t('loadFailed'))
      setRows([])
    }
  }

  useEffect(() => { reload() }, [])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = rows || []
    if (!needle) return list
    return list.filter((r) => `${r.email || ''} ${r.nameAr || ''} ${r.nameEn || ''}`.toLowerCase().includes(needle))
  }, [rows, q])

  const editing = (rows || []).find((r) => r.userId === editId) || null

  const submitNew = async () => {
    setBusy(true)
    try {
      const preset = ROLE_PRESETS[draft.roleKey]
      await addAssistant({
        email: draft.email,
        nameAr: draft.nameAr,
        nameEn: draft.nameEn,
        roleKey: draft.roleKey,
        perms: preset ? preset.perms : [],
        days: Number(draft.days) || 0,
        note: draft.note,
        actor: auth.getCurrentUser(),
      })
      setAdding(false)
      setDraft({ email: '', roleKey: 'moderator', days: 0, nameAr: '', nameEn: '', note: '' })
      setToast(L('تمت إضافة المساعد ومنح الصلاحيات', 'Assistant added'))
      await reload()
    } catch (e) {
      const code = e?.code || ''
      if (code === 'USER_NOT_FOUND') setToast(L('لا يوجد حساب مسجّل بهذا البريد. اطلب منه إنشاء حساب في نايا أولًا.', 'No account uses that email. Ask them to sign up first.'))
      else if (code === 'ALREADY_ASSISTANT') setToast(L('هذا الحساب مسؤول بالفعل.', 'This account is already an assistant.'))
      else if (code === 'EMAIL_REQUIRED') setToast(L('أدخل بريدًا صحيحًا.', 'Enter a valid email.'))
      else setToast(L('تعذّر الحفظ. تحقق من البريد وحاول مجددًا.', 'Could not save. Check the email and try again.'))
    } finally { setBusy(false) }
  }

  const toggleActive = async (row) => {
    try {
      await updateAssistant(row.userId, { active: row.active === false }, auth.getCurrentUser())
      setToast(row.active === false ? L('تم تفعيل المساعد', 'Assistant enabled') : L('تم إيقاف وصول المساعد', 'Assistant access removed'))
      await reload()
    } catch { setToast(L('تعذّر التغيير', 'Could not change')) }
  }

  const drop = async (row) => {
    try {
      await removeAssistant(row.userId, auth.getCurrentUser())
      setToast(L('تم حذف المساعد', 'Assistant deleted'))
      setEditId(null)
      await reload()
    } catch { setToast(L('تعذّر الحذف', 'Could not delete')) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-xl font-bold text-white">{L('المسؤولون والصلاحيات', 'Admins and permissions')}</h2>
          <p className="text-[11px] text-slate-400 mt-1 max-w-xl leading-relaxed">
            {L('صلاحيات كل مساعد تُحدد هنا واحدًا واحدًا. المالك لا يمكن تجاوزه أبدًا، والصلاحيات المحظورة على المساعدين مذكورة أدناه.', 'Each assistant holds exactly the switches you grant. The owner is never outranked; the powers assistants can never hold are listed below.')}
          </p>
        </div>
        {owner ? (
          <Btn variant="gold" onClick={() => setAdding(true)} className="!min-h-[40px] !text-xs">
            <UserPlus size={14} /> {L('إضافة مساعد', 'Add assistant')}
          </Btn>
        ) : null}
      </div>

      {!owner ? (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-[11px] text-amber-100">
          {L('هذه القائمة يراها المالك فقط ولا يستطيع أي مساعد تعديل الصلاحيات.', 'Only the owner sees this roster; no assistant can edit permissions.')}
        </div>
      ) : null}

      <div className="relative">
        <Search size={14} className="absolute top-1/2 -translate-y-1/2 start-3.5 text-slate-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={L('ابحث بالبريد أو الاسم…', 'Search by email or name…')}
          className="w-full rounded-xl bg-[#120d22] border border-white/10 ps-9 pe-3 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-amber-400/50 min-h-[44px]"
        />
      </div>

      {err ? (
        <Card className="border-rose-500/30">
          <p className="text-sm text-rose-200">{err}</p>
          <Btn variant="soft" className="mt-3 !min-h-[38px] !text-xs" onClick={reload}>{t('retry')}</Btn>
        </Card>
      ) : rows === null ? <Loading label={t('loading')} /> : filtered.length === 0 ? (
        <Card><p className="text-sm text-slate-500">{L('لا يوجد مساعدون بعد. أضف مسؤولًا وحدد صلاحياته.', 'No assistants yet. Add one and choose their powers.')}</p></Card>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {filtered.map((r) => {
            const preset = ROLE_PRESETS[r.roleKey]
            const expired = r.expiresAt ? new Date(r.expiresAt).getTime() < Date.now() : false
            const on = r.active !== false && !expired
            return (
              <div key={r.userId} className="rounded-2xl bg-[#0f1220] border border-white/10 p-3.5">
                <div className="flex items-start gap-3">
                  <Avatar src={r.avatarUrl} name={r.nameAr || r.email} size={40} zoomable={false} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{lang === 'ar' ? (r.nameAr || r.nameEn) : (r.nameEn || r.nameAr) || r.email}</p>
                    <p className="text-[11px] text-slate-500 truncate" dir="ltr">{r.email}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <Badge tone={on ? 'green' : 'rose'}>{on ? L('نشط', 'Active') : expired ? L('انتهت المدة', 'Expired') : L('موقوف', 'Disabled')}</Badge>
                      <Badge tone="gold">{preset ? (lang === 'ar' ? preset.ar : preset.en) : L('دور مخصص', 'Custom role')}</Badge>
                      <span className="text-[10px] text-slate-500">{(r.perms || []).length} {L('صلاحية', 'powers')}</span>
                    </div>
                  </div>
                </div>
                {r.expiresAt ? (
                  <p className="text-[10px] text-slate-500 mt-2 flex items-center gap-1"><Clock size={10} /> {L('ينتهي', 'Ends')}: {fmtDate(r.expiresAt, lang)}</p>
                ) : null}
                <div className="flex gap-1.5 mt-3">
                  <button onClick={() => setEditId(r.userId)} className="flex-1 rounded-xl bg-white/5 px-2 py-2 text-[11px] font-semibold text-slate-200 min-h-[38px] flex items-center justify-center gap-1">
                    <KeyRound size={12} /> {L('الصلاحيات', 'Powers')}
                  </button>
                  {owner ? (
                    <>
                      <button onClick={() => toggleActive(r)} className="rounded-xl bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-slate-200 min-h-[38px]">
                        {on ? <PauseCircle size={13} /> : <PlayCircle size={13} />}
                      </button>
                      <button onClick={() => drop(r)} className="rounded-xl bg-rose-500/10 px-2.5 py-2 text-rose-300 min-h-[38px]">
                        <Trash2 size={13} />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-[#0b0e18] p-4">
        <h3 className="text-xs font-bold text-amber-200 flex items-center gap-1.5"><ShieldCheck size={13} /> {L('صلاحيات محظورة على كل المساعدين', 'Powers no assistant can ever hold')}</h3>
        <ul className="mt-2 grid sm:grid-cols-2 gap-1.5">
          {OWNER_ONLY.map((o) => (
            <li key={o.en} className="text-[11px] text-slate-400 flex items-start gap-1.5">
              <span className="text-rose-300 mt-0.5">•</span> {lang === 'ar' ? o.ar : o.en}
            </li>
          ))}
        </ul>
        <p className="text-[10px] text-slate-500 mt-3 leading-relaxed">
          {L('الصلاحيات أعلاه مفروضة بقواعد الخادم على مستوى الأدوار، والمفاتيح الدقيقة تُطبَّق داخل لوحة الإدارة نفسها. المالك يملك كل شيء دائمًا.', 'The powers above are blocked by the server-wide role rules; the fine switches are enforced by the dashboard itself. The owner always holds everything.')}
        </p>
      </div>

      <Modal open={adding} onClose={() => setAdding(false)} title={L('إضافة مساعد', 'Add assistant')} wide>
        <div className="space-y-3">
          <Field label={L('البريد الإلكتروني', 'Email')} hint={L('يجب أن يكون بريد حساب مسجّل في نايا.', 'Must be the email of an existing NAYA account.')}>
            <Input value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} dir="ltr" placeholder="name@example.com" />
          </Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={L('الاسم بالعربية', 'Name (Arabic)')}><Input value={draft.nameAr} onChange={(e) => setDraft((d) => ({ ...d, nameAr: e.target.value }))} /></Field>
            <Field label={L('الاسم بالإنجليزية', 'Name (English)')}><Input value={draft.nameEn} onChange={(e) => setDraft((d) => ({ ...d, nameEn: e.target.value }))} dir="ltr" /></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={L('الدور', 'Role')}>
              <Select value={draft.roleKey} onChange={(e) => setDraft((d) => ({ ...d, roleKey: e.target.value }))}>
                {Object.entries(ROLE_PRESETS).map(([k, v]) => <option key={k} value={k}>{lang === 'ar' ? v.ar : v.en}</option>)}
              </Select>
            </Field>
            <Field label={L('مدة الوصول (أيام)', 'Access for (days)')} hint={L('اتركه صفرًا لوصول دائم.', 'Leave 0 for permanent access.')}>
              <Input type="number" value={draft.days} onChange={(e) => setDraft((d) => ({ ...d, days: e.target.value }))} />
            </Field>
          </div>
          <Field label={L('ملاحظة وظيفية', 'Work note')}>
            <Input value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
          </Field>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {L('تُمنح الصلاحيات المبدئية من الدور المختار، ثم تعدّلها واحدًا واحدًا من زر «الصلاحيات».', 'The chosen role sets the starting powers; you then adjust them one by one.')}
          </p>
          <Btn variant="gold" onClick={submitNew} loading={busy} disabled={!draft.email.trim()}>{L('إضافة', 'Add')}</Btn>
        </div>
      </Modal>

      <PermEditor row={editing} onClose={() => setEditId(null)} onSaved={reload} setToast={setToast} owner={owner} L={L} />
      <Toast message={toast} />
    </div>
  )
}

function PermEditor({ row, onClose, onSaved, setToast, owner, L }) {
  const { lang } = useLang()
  const [perms, setPerms] = useState([])
  const [roleKey, setRoleKey] = useState('custom')
  const [busy, setBusy] = useState(false)
  const [confirmDrop, setConfirmDrop] = useState(true)

  useEffect(() => {
    if (!row) return
    setPerms(row.perms || [])
    setRoleKey(row.roleKey || 'custom')
  }, [row])

  if (!row) return null

  const toggle = (k) => setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))

  const save = async () => {
    setBusy(true)
    try {
      await updateAssistant(row.userId, { perms, roleKey }, auth.getCurrentUser())
      setToast(L('تم حفظ الصلاحيات', 'Permissions saved'))
      onClose()
      await onSaved()
    } catch { setToast(L('تعذّر الحفظ', 'Could not save')) }
    finally { setBusy(false) }
  }

  return (
    <Modal open={!!row} onClose={onClose} title={L('صلاحيات المساعد', 'Assistant powers')} wide>
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone="gold">{row.email}</Badge>
          <button onClick={() => setPerms(ALL_PERMS)} className="text-[10px] text-emerald-300 underline">{L('منح الكل', 'Grant all')}</button>
          <button onClick={() => setPerms([])} className="text-[10px] text-rose-300 underline">{L('سحب الكل', 'Revoke all')}</button>
        </div>

        {!owner ? (
          <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
            <AlertTriangle size={12} className="inline me-1" />
            {L('التعديل متاح للمالك فقط.', 'Only the owner can edit.')}
          </div>
        ) : null}

        <Field label={L('الدور', 'Role')}>
          <Select value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
            {Object.entries(ROLE_PRESETS).map(([k, v]) => <option key={k} value={k}>{lang === 'ar' ? v.ar : v.en}</option>)}
            <option value="custom">{L('مخصص', 'Custom')}</option>
          </Select>
        </Field>

        <div className="space-y-3 max-h-[52vh] overflow-y-auto pe-1">
          {PERM_GROUPS.map((g) => (
            <div key={g.key} className="rounded-xl border border-white/10 bg-[#0b0e18] p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-bold text-amber-200">{lang === 'ar' ? g.ar : g.en}</p>
                <button
                  onClick={() => {
                    const keys = g.perms.map((p) => p.k)
                    const allOn = keys.every((k) => perms.includes(k))
                    setPerms((p) => (allOn ? p.filter((k) => !keys.includes(k)) : [...new Set([...p, ...keys])]))
                  }}
                  className="text-[10px] text-slate-400 underline"
                >
                  {L('تبديل المجموعة', 'Toggle group')}
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {g.perms.map((p) => {
                  const on = perms.includes(p.k)
                  return (
                    <button
                      key={p.k}
                      disabled={!owner}
                      onClick={() => toggle(p.k)}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[11px] text-start min-h-[38px] ${on ? 'bg-emerald-500/12 text-emerald-100' : 'bg-white/5 text-slate-400'} disabled:opacity-60`}
                    >
                      <span className="truncate">{lang === 'ar' ? p.ar : p.en}</span>
                      <span className={`w-8 h-4.5 rounded-full p-0.5 shrink-0 ${on ? 'bg-emerald-500' : 'bg-white/15'}`} style={{ height: 18, width: 32 }}>
                        <span className={`block w-3.5 h-3.5 rounded-full bg-white transition ${on ? 'translate-x-3.5' : ''}`} style={{ height: 14, width: 14 }} />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {confirmDrop ? (
          <Btn variant="gold" onClick={save} loading={busy} disabled={!owner}>{L('حفظ الصلاحيات', 'Save powers')}</Btn>
        ) : null}
      </div>
    </Modal>
  )
}
