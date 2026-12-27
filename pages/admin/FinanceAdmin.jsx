import React, { useEffect, useRef, useState } from 'react'
import {
  Coins, Plus, Save, ArrowUp, ArrowDown, Eye, EyeOff, Upload, Tag, Pencil, Landmark, Check, ImageIcon,
} from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { useLiveShared } from '../../lib/useLive'
import { db } from '../../lib/db'
import { storage } from '../../lib/storage'
import {
  C, GROUP, DEFAULT_SETTINGS, DEFAULT_PACKAGES, DEFAULT_PAYMENT_METHODS, DEFAULT_GIFT_CATEGORIES,
  PAYMENT_METHOD_PRESETS, loadSettings, saveSettings, logAudit, money,
} from '../../hooks/data'
import { Btn, Field, Input, Select, Toast, Loading, Empty, Badge, Modal, Coin } from '../../components/ui'

const card = 'rounded-2xl bg-[#0f1220] border border-white/10 p-3.5'
const rowInput = 'w-full rounded-lg bg-[#151a2c] border border-white/10 px-2.5 py-1.5 text-[11px] text-white placeholder:text-violet-300/30'

// Idempotent seed: only after a load that actually returned a list, and only when
// that list is empty — a second device or a slow read never re-seeds.
function useSeeded(collection, defaults) {
  const { data, loading } = useLiveShared(collection, { limit: 100 })
  const done = useRef(false)
  useEffect(() => {
    if (loading || done.current || !Array.isArray(data)) return
    done.current = true
    if (data.length) return
    ;(async () => {
      try {
        for (const row of defaults) {
          await db.upsertShared(collection, row, row.id, { visibleTo: 'public', groupId: GROUP })
        }
      } catch { /* seeding is best-effort; the list stays editable anyway */ }
    })()
  }, [loading, data, collection, defaults])
  return { data: Array.isArray(data) ? data : [], loading }
}

function SaveBtn({ busy, onClick, label }) {
  return (
    <Btn onClick={onClick} loading={busy} className="min-h-[40px]">
      <Save size={14} /> {label}
    </Btn>
  )
}

// A logo / picture field: upload a file, or paste a URL. Both land in the same field.
function ImageField({ label, value, onChange, square }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef(null)

  const pick = async (e) => {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    setBusy(true)
    setErr('')
    try {
      const up = await storage.upload(file, `naya-${Date.now()}-${(file.name || 'image').replace(/\s+/g, '-')}`)
      if (up?.url) onChange(up.url)
      else setErr(t('finUploadFailed'))
    } catch { setErr(t('finUploadFailed')) } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Field label={label}>
      <div className="flex items-start gap-2">
        <div className={`${square ? 'w-12 h-12' : 'w-12 h-12'} rounded-xl bg-[#151a2c] border border-white/10 overflow-hidden shrink-0 grid place-items-center`}>
          {value ? (
            <img src={value} alt="" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
          ) : (
            <ImageIcon size={16} className="text-violet-300/30" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Input value={value || ''} onChange={(e) => onChange(e.target.value)} dir="ltr" placeholder="https://…" />
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => fileRef.current && fileRef.current.click()}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 text-violet-200 px-2 py-1.5 text-[11px] font-semibold disabled:opacity-50"
            >
              <Upload size={12} /> {busy ? t('saving') : t('finUpload')}
            </button>
            {value ? (
              <button type="button" onClick={() => onChange('')} className="text-[11px] text-rose-300/80 px-1.5 py-1">
                {t('finRemove')}
              </button>
            ) : null}
          </div>
          {err ? <p className="text-[10px] text-rose-300">{err}</p> : null}
        </div>
        <input ref={fileRef} type="file" accept="image/*" onChange={pick} className="hidden" />
      </div>
    </Field>
  )
}

function MoveButtons({ onUp, onDown }) {
  const { t } = useLang()
  return (
    <div className="flex items-center gap-1">
      <button onClick={onUp} title={t('finMoveUp')} className="rounded-lg bg-white/5 p-1.5 text-violet-200/70 hover:bg-white/10">
        <ArrowUp size={13} />
      </button>
      <button onClick={onDown} title={t('finMoveDown')} className="rounded-lg bg-white/5 p-1.5 text-violet-200/70 hover:bg-white/10">
        <ArrowDown size={13} />
      </button>
    </div>
  )
}

// Reorder by swapping the neighbours' `order` values — both rows stay, nothing is deleted.
async function swapOrder(collection, list, row, dir) {
  try {
    const sorted = list.slice().sort((a, b) => (a.order || 0) - (b.order || 0))
    const i = sorted.findIndex((r) => r.id === row.id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= sorted.length) return
    const a = sorted[i]
    const b = sorted[j]
    const ao = Number(a.order || i + 1)
    const bo = Number(b.order || j + 1)
    await db.updateShared(collection, a.id, { order: bo })
    await db.updateShared(collection, b.id, { order: ao })
  } catch { /* order is cosmetic: a refused swap leaves the list untouched */ }
}

// ── Coin pricing + top-up packages ──────────────────────────
export function PackagesSection({ profile }) {
  const { t, lang } = useLang()
  const { data: pkgRows, loading } = useSeeded(C.packages, DEFAULT_PACKAGES)
  const [settings, setSettings] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ coins: 100, price: 25, bonus: 0, labelAr: '', labelEn: '' })
  const [edit, setEdit] = useState(null)

  useEffect(() => {
    loadSettings().then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s })).catch(() => setSettings({ ...DEFAULT_SETTINGS }))
  }, [])

  const rows = (pkgRows || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0))
  const symbol = settings?.currencySymbol || ''

  const savePricing = async () => {
    setBusy(true)
    setToast('')
    try {
      await saveSettings({
        currency: settings.currency || 'EGP',
        currencySymbol: settings.currencySymbol || '',
        coinPriceLocal: Number(settings.coinPriceLocal) || 0,
        minTopup: Number(settings.minTopup) || 0,
        maxTopup: Number(settings.maxTopup) || 0,
      }, profile)
      setToast(t('finSaved'))
    } catch { setToast(t('finError')) } finally { setBusy(false) }
  }

  const addPackage = async () => {
    if (!Number(draft.coins)) { setToast(t('finError')); return }
    setBusy(true)
    try {
      const id = `pkg-${Date.now().toString(36)}`
      await db.insertShared(C.packages, {
        coins: Number(draft.coins) || 0,
        price: Number(draft.price) || 0,
        bonus: Number(draft.bonus) || 0,
        currency: settings?.currency || 'EGP',
        labelAr: draft.labelAr || '',
        labelEn: draft.labelEn || '',
        order: (rows.length ? Math.max(...rows.map((r) => Number(r.order || 0))) : 0) + 1,
        hidden: false,
      }, id, { visibleTo: 'public', groupId: GROUP })
      await logAudit('package.create', { id, coins: draft.coins, price: draft.price }, profile)
      setDraft({ coins: 100, price: 25, bonus: 0, labelAr: '', labelEn: '' })
      setAdding(false)
      setToast(t('finSaved'))
    } catch (e) { setToast(`${t('finError')}: ${e?.message || e?.details || 'تعذر إضافة الباقة'}`) } finally { setBusy(false) }
  }

  const patch = async (pkg, fields) => {
    setBusy(true)
    setToast('')
    try {
      await db.updateShared(C.packages, pkg.id, fields)
      await logAudit('package.update', { id: pkg.id, ...fields }, profile)
      setToast(t('finSaved'))
      return true
    } catch (e) { setToast(`${t('finError')}: ${e?.message || e?.details || 'تعذر حفظ الباقة أو العرض'}`); return false } finally { setBusy(false) }
  }

  if (!settings) return <Loading label={t('loading')} />

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold text-white">{t('finPackages')}</h2>
        <p className="text-[11px] text-violet-300/50 mt-1">{t('finPackagesNote')}</p>
      </div>

      <div className={card + ' space-y-3'}>
        <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Coins size={15} className="text-amber-300" /> {t('finPricing')}</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <Field label={t('finCurrency')}>
            <Select value={settings.currency || 'EGP'} onChange={(e) => setSettings((s) => ({ ...s, currency: e.target.value }))}>
              <option value="EGP">EGP — جنيه مصري</option>
              <option value="SAR">SAR — ريال سعودي</option>
              <option value="AED">AED — درهم</option>
              <option value="KWD">KWD — دينار كويتي</option>
              <option value="QAR">QAR — ريال قطري</option>
              <option value="USD">USD — دولار</option>
            </Select>
          </Field>
          <Field label={t('finCurrencySymbol')}>
            <Input value={settings.currencySymbol || ''} onChange={(e) => setSettings((s) => ({ ...s, currencySymbol: e.target.value }))} />
          </Field>
          <Field label={t('finCoinPriceLocal')} hint={t('finCoinPriceHint')}>
            <Input type="number" step="0.01" value={settings.coinPriceLocal ?? 0} onChange={(e) => setSettings((s) => ({ ...s, coinPriceLocal: e.target.value }))} />
          </Field>
          <Field label={t('finMinTopup')}>
            <Input type="number" value={settings.minTopup ?? 0} onChange={(e) => setSettings((s) => ({ ...s, minTopup: e.target.value }))} />
          </Field>
          <Field label={t('finMaxTopup')}>
            <Input type="number" value={settings.maxTopup ?? 0} onChange={(e) => setSettings((s) => ({ ...s, maxTopup: e.target.value }))} />
          </Field>
          <div className="flex items-end">
            <SaveBtn busy={busy} onClick={savePricing} label={t('finSave')} />
          </div>
        </div>
        <p className="text-[11px] text-violet-300/40 leading-relaxed">{t('finPricingNote')}</p>
      </div>

      <div className={card + ' space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">{t('finPackagesList')}</h3>
          <button onClick={() => setAdding((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 text-violet-200 px-2.5 py-1.5 text-[11px] font-semibold">
            <Plus size={12} /> {t('finAddPackage')}
          </button>
        </div>

        {adding ? (
          <div className="rounded-xl bg-[#0b0e18] border border-white/10 p-3 space-y-2.5">
            <div className="grid sm:grid-cols-3 gap-2.5">
              <Field label={t('finPackageCoins')}><Input type="number" value={draft.coins} onChange={(e) => setDraft((d) => ({ ...d, coins: e.target.value }))} /></Field>
              <Field label={`${t('finPackagePrice')} (${symbol || settings.currency})`}><Input type="number" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} /></Field>
              <Field label={t('finPackageBonus')}><Input type="number" value={draft.bonus} onChange={(e) => setDraft((d) => ({ ...d, bonus: e.target.value }))} /></Field>
              <Field label={`${t('finPackageLabel')} (AR)`}><Input value={draft.labelAr} onChange={(e) => setDraft((d) => ({ ...d, labelAr: e.target.value }))} /></Field>
              <Field label={`${t('finPackageLabel')} (EN)`}><Input value={draft.labelEn} onChange={(e) => setDraft((d) => ({ ...d, labelEn: e.target.value }))} /></Field>
            </div>
            <div className="flex gap-2">
              <SaveBtn busy={busy} onClick={addPackage} label={t('finAddPackage')} />
              <Btn variant="soft" onClick={() => setAdding(false)}>{t('cancel')}</Btn>
            </div>
          </div>
        ) : null}

        {loading ? <Loading /> : rows.length === 0 ? (
          <Empty icon={Coins} title={t('finNoPackages')} />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {rows.map((p) => {
              const total = Number(p.coins || 0) + Number(p.bonus || 0)
              return (
                <div key={p.id} className={`rounded-2xl border p-3 ${p.hidden ? 'bg-[#0b0e18] border-white/5 opacity-60' : 'bg-[#0f1220] border-white/10'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-lg font-extrabold text-white leading-none flex items-center gap-1">
                        {Number(p.coins || 0).toLocaleString('en-US')} <Coins size={13} className="text-amber-300" />
                      </p>
                      {Number(p.bonus) > 0 ? <p className="text-[10px] text-emerald-300 mt-1">+{Number(p.bonus).toLocaleString('en-US')} {t('finBonus')}</p> : null}
                      {p.labelAr || p.labelEn ? (
                        <p className="text-[10px] text-violet-300/60 mt-1 truncate">{lang === 'ar' ? (p.labelAr || p.labelEn) : (p.labelEn || p.labelAr)}</p>
                      ) : null}
                    </div>
                    <Badge tone={p.hidden ? 'slate' : 'green'}>{p.hidden ? t('finInactive') : t('finActive')}</Badge>
                  </div>
                  <p className="text-sm font-semibold text-amber-200 mt-2">{p.offerEnabled && p.offerPrice != null ? <><span className="line-through text-slate-500 me-2">{money(p.price, settings)}</span>{money(p.offerPrice, settings)} <span className="text-[10px] text-emerald-300">عرض</span></> : money(p.price, settings)}</p>
                  <p className="text-[10px] text-violet-300/40 mt-0.5">{t('finTotalCoins')}: {total.toLocaleString('en-US')}</p>
                  <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                    <button onClick={() => setEdit(p)} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-violet-200/80 hover:bg-white/10">
                      <Pencil size={12} /> {t('finEdit')}
                    </button>
                    <button
                      onClick={() => patch(p, { hidden: !p.hidden })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${p.hidden ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-violet-200/60'}`}
                    >
                      {p.hidden ? <Eye size={12} /> : <EyeOff size={12} />} {p.hidden ? t('finActivate') : t('finPause')}
                    </button>
                    <MoveButtons
                      onUp={() => swapOrder(C.packages, rows, p, -1)}
                      onDown={() => swapOrder(C.packages, rows, p, +1)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {edit ? (
        <Modal open onClose={() => setEdit(null)} title={t('finEditPackage')}>
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t('finPackageCoins')}>
                <Input type="number" value={edit.coins ?? 0} onChange={(e) => setEdit((p) => ({ ...p, coins: e.target.value }))} />
              </Field>
              <Field label={t('finPackageBonus')}>
                <Input type="number" value={edit.bonus ?? 0} onChange={(e) => setEdit((p) => ({ ...p, bonus: e.target.value }))} />
              </Field>
            </div>
            <Field label={`${t('finPackagePrice')} (${symbol || settings.currency})`}>
              <Input type="number" value={edit.price ?? 0} onChange={(e) => setEdit((p) => ({ ...p, price: e.target.value }))} />
            </Field>
            <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-sm font-semibold text-amber-100"><input type="checkbox" checked={!!edit.offerEnabled} onChange={(e) => setEdit((p) => ({ ...p, offerEnabled: e.target.checked }))} />تفعيل عرض خاص لهذه الباقة</label>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="سعر العرض"><Input type="number" min="0" step="0.01" value={edit.offerPrice ?? ''} onChange={(e) => setEdit((p) => ({ ...p, offerPrice: e.target.value }))} /></Field>
                <Field label="كوينز إضافية أثناء العرض"><Input type="number" min="0" value={edit.offerBonus ?? 0} onChange={(e) => setEdit((p) => ({ ...p, offerBonus: e.target.value }))} /></Field>
              </div>
              <Field label="عنوان العرض"><Input value={edit.offerTitleAr || ''} onChange={(e) => setEdit((p) => ({ ...p, offerTitleAr: e.target.value }))} placeholder="عرض لفترة محدودة" /></Field>
              <Field label="وصف العرض"><Input value={edit.offerTextAr || ''} onChange={(e) => setEdit((p) => ({ ...p, offerTextAr: e.target.value }))} placeholder="اشحن الآن واحصل على كوينز إضافية" /></Field>
              <label className="flex items-center gap-2 text-xs text-violet-100"><input type="checkbox" checked={!!edit.offerPopup} onChange={(e) => setEdit((p) => ({ ...p, offerPopup: e.target.checked }))} />إظهار العرض تلقائيًا عند دخول العميل</label>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="بداية العرض"><Input type="datetime-local" value={edit.offerStartsAt ? new Date(edit.offerStartsAt).toISOString().slice(0,16) : ''} onChange={(e) => setEdit((p) => ({ ...p, offerStartsAt: e.target.value ? new Date(e.target.value).toISOString() : null }))} /></Field>
                <Field label="نهاية العرض"><Input type="datetime-local" value={edit.offerEndsAt ? new Date(edit.offerEndsAt).toISOString().slice(0,16) : ''} onChange={(e) => setEdit((p) => ({ ...p, offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null }))} /></Field>
              </div>
              <p className="text-[10px] leading-5 text-amber-100/60">اترك التاريخين فارغين إذا أردت استمرار العرض حتى توقفه يدويًا. لا تضع سعر عرض أعلى من السعر الأساسي.</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={`${t('finPackageLabel')} (AR)`}>
                <Input value={edit.labelAr || ''} onChange={(e) => setEdit((p) => ({ ...p, labelAr: e.target.value }))} />
              </Field>
              <Field label={`${t('finPackageLabel')} (EN)`}>
                <Input value={edit.labelEn || ''} onChange={(e) => setEdit((p) => ({ ...p, labelEn: e.target.value }))} />
              </Field>
            </div>
            <div className="flex gap-2 pt-1">
              <Btn
                className="flex-1"
                loading={busy}
                onClick={async () => {
                  const ok = await patch(edit, {
                    coins: Number(edit.coins) || 0,
                    bonus: Number(edit.bonus) || 0,
                    price: Number(edit.price) || 0,
                    offerEnabled: !!edit.offerEnabled,
                    offerPrice: edit.offerPrice === '' || edit.offerPrice == null ? null : Number(edit.offerPrice),
                    offerBonus: Math.max(0, Number(edit.offerBonus) || 0),
                    offerTitleAr: edit.offerTitleAr || '',
                    offerTextAr: edit.offerTextAr || '',
                    offerPopup: !!edit.offerPopup,
                    offerStartsAt: edit.offerStartsAt || null,
                    offerEndsAt: edit.offerEndsAt || null,
                    labelAr: edit.labelAr || '',
                    labelEn: edit.labelEn || '',
                  })
                  if (ok) setEdit(null)
                }}
              >
                <Check size={14} /> {t('finSave')}
              </Btn>
              <Btn variant="soft" className="flex-1" onClick={() => setEdit(null)}>{t('cancel')}</Btn>
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast} />
    </div>
  )
}


/* ── Dedicated offer management ───────────────────────────── */
export function OffersSection({ profile }) {
  const { data: packages, loading } = useLiveShared(C.packages, { limit: 100 })
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [draft, setDraft] = useState({
    packageId: '', offerPrice: '', offerBonus: 0, offerTitleAr: '',
    offerTextAr: '', offerPopup: true, offerStartsAt: '', offerEndsAt: '',
  })
  const rows = (packages || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0))
  const activeOffers = rows.filter((p) => p.offerEnabled)

  const saveOffer = async () => {
    const pkg = rows.find((p) => p.id === draft.packageId)
    const price = Number(draft.offerPrice)
    if (!pkg || draft.offerPrice === '' || !Number.isFinite(price) || price < 0 || price >= Number(pkg.price || 0)) {
      setToast('اختر باقة وأدخل سعر عرض أقل من السعر الأساسي.')
      return
    }
    setBusy(true); setToast('')
    try {
      const fields = {
        offerEnabled: true,
        offerPrice: price,
        offerBonus: Math.max(0, Number(draft.offerBonus) || 0),
        offerTitleAr: draft.offerTitleAr || 'عرض لفترة محدودة',
        offerTextAr: draft.offerTextAr || '',
        offerPopup: !!draft.offerPopup,
        offerStartsAt: draft.offerStartsAt ? new Date(draft.offerStartsAt).toISOString() : null,
        offerEndsAt: draft.offerEndsAt ? new Date(draft.offerEndsAt).toISOString() : null,
      }
      await db.updateShared(C.packages, pkg.id, fields)
      await logAudit('package.offer.create', { id: pkg.id, ...fields }, profile)
      setDraft({ packageId: '', offerPrice: '', offerBonus: 0, offerTitleAr: '', offerTextAr: '', offerPopup: true, offerStartsAt: '', offerEndsAt: '' })
      setShowForm(false)
      setToast('تم حفظ العرض بنجاح.')
    } catch (e) {
      setToast(`تعذر حفظ العرض: ${e?.message || e?.details || 'تحقق من صلاحيات الإدارة والاتصال'}`)
    } finally { setBusy(false) }
  }

  const toggleOffer = async (pkg) => {
    setBusy(true); setToast('')
    try {
      await db.updateShared(C.packages, pkg.id, { offerEnabled: !pkg.offerEnabled })
      await logAudit('package.offer.toggle', { id: pkg.id, enabled: !pkg.offerEnabled }, profile)
      setToast(pkg.offerEnabled ? 'تم إيقاف العرض.' : 'تم تفعيل العرض.')
    } catch (e) { setToast(`تعذر تحديث العرض: ${e?.message || e?.details || 'خطأ غير معروف'}`) }
    finally { setBusy(false) }
  }

  const eligible = rows.filter((p) => !p.offerEnabled)
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-display text-xl font-bold text-white">إدارة العروض</h2>
          <p className="text-[11px] text-violet-300/50 mt-1">أنشئ عرضًا على باقة كوينز موجودة، وحدد سعره وظهوره للعملاء.</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 text-violet-200 px-3 py-2 text-xs font-semibold">
          <Plus size={13} /> إضافة عرض
        </button>
      </div>

      {showForm ? (
        <div className={card + ' space-y-3'}>
          <h3 className="text-sm font-semibold text-white">عرض جديد</h3>
          <Field label="باقة الكوينز">
            <Select value={draft.packageId} onChange={(e) => setDraft((d) => ({ ...d, packageId: e.target.value }))}>
              <option value="">اختر الباقة</option>
              {eligible.map((p) => <option key={p.id} value={p.id}>{Number(p.coins || 0).toLocaleString('en-US')} كوينز — {money(p.price, { currencySymbol: 'ج.م' })}</option>)}
            </Select>
          </Field>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <Field label="سعر العرض"><Input type="number" min="0" step="0.01" value={draft.offerPrice} onChange={(e) => setDraft((d) => ({ ...d, offerPrice: e.target.value }))} /></Field>
            <Field label="كوينز إضافية"><Input type="number" min="0" value={draft.offerBonus} onChange={(e) => setDraft((d) => ({ ...d, offerBonus: e.target.value }))} /></Field>
            <Field label="عنوان العرض"><Input value={draft.offerTitleAr} onChange={(e) => setDraft((d) => ({ ...d, offerTitleAr: e.target.value }))} placeholder="عرض لفترة محدودة" /></Field>
            <Field label="وصف العرض"><Input value={draft.offerTextAr} onChange={(e) => setDraft((d) => ({ ...d, offerTextAr: e.target.value }))} placeholder="اشحن الآن واستفد من العرض" /></Field>
            <Field label="بداية العرض"><Input type="datetime-local" value={draft.offerStartsAt} onChange={(e) => setDraft((d) => ({ ...d, offerStartsAt: e.target.value }))} /></Field>
            <Field label="نهاية العرض"><Input type="datetime-local" value={draft.offerEndsAt} onChange={(e) => setDraft((d) => ({ ...d, offerEndsAt: e.target.value }))} /></Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-violet-100"><input type="checkbox" checked={draft.offerPopup} onChange={(e) => setDraft((d) => ({ ...d, offerPopup: e.target.checked }))} /> إظهار العرض تلقائيًا عند دخول العميل</label>
          <div className="flex gap-2">
            <SaveBtn busy={busy} onClick={saveOffer} label="حفظ العرض" />
            <Btn variant="soft" onClick={() => setShowForm(false)}>إلغاء</Btn>
          </div>
          {eligible.length === 0 ? <p className="text-[11px] text-amber-200">كل الباقات عليها عروض بالفعل. أوقف عرضًا قائمًا أو أضف باقة جديدة أولًا.</p> : null}
        </div>
      ) : null}

      {loading ? <Loading /> : activeOffers.length === 0 ? (
        <Empty icon={Tag} title="لا توجد عروض مضافة حاليًا" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {activeOffers.map((p) => (
            <div key={p.id} className={card + ' space-y-2'}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-white">{p.offerTitleAr || 'عرض خاص'}</p>
                <Badge tone="green">مفعّل</Badge>
              </div>
              <p className="text-xs text-violet-200">{Number(p.coins || 0).toLocaleString('en-US')} كوينز</p>
              <p className="text-sm font-semibold text-amber-200">{money(p.offerPrice, { currencySymbol: 'ج.م' })} <span className="text-xs line-through text-slate-500">{money(p.price, { currencySymbol: 'ج.م' })}</span></p>
              {p.offerTextAr ? <p className="text-[11px] text-slate-400">{p.offerTextAr}</p> : null}
              <p className="text-[10px] text-violet-300/50">{p.offerPopup ? 'يظهر تلقائيًا للعميل' : 'لا يظهر تلقائيًا'}</p>
              <button disabled={busy} onClick={() => toggleOffer(p)} className="rounded-lg bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-200 disabled:opacity-50">إيقاف العرض</button>
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}

// ── Funding rails: e-wallets, bank accounts, logos, order ───
const EMPTY_METHOD = { nameAr: '', nameEn: '', account: '', holder: '', logo: '', detailAr: '', detailEn: '' }

export function PaymentMethodsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useSeeded(C.paymentMethods, DEFAULT_PAYMENT_METHODS)
  const [form, setForm] = useState(EMPTY_METHOD)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [edit, setEdit] = useState(null)

  const sorted = (rows || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0))

  const pickPreset = (key) => {
    const p = PAYMENT_METHOD_PRESETS.find((x) => x.key === key)
    if (!p) return
    setForm((f) => ({ ...f, nameAr: p.nameAr, nameEn: p.nameEn }))
  }

  const add = async () => {
    if (!form.nameAr && !form.nameEn) { setToast(t('finError')); return }
    setBusy(true)
    setToast('')
    try {
      const id = `pm-${Date.now().toString(36)}`
      await db.insertShared(C.paymentMethods, {
        nameAr: form.nameAr,
        nameEn: form.nameEn,
        account: form.account,
        holder: form.holder,
        logo: form.logo,
        detailAr: form.detailAr,
        detailEn: form.detailEn,
        order: (sorted.length ? Math.max(...sorted.map((r) => Number(r.order || 0))) : 0) + 1,
        hidden: false,
      }, id, { visibleTo: 'public', groupId: GROUP })
      await logAudit('payment_method.create', { id, nameAr: form.nameAr, nameEn: form.nameEn }, profile)
      setForm(EMPTY_METHOD)
      setToast(t('finSaved'))
    } catch { setToast(t('finError')) } finally { setBusy(false) }
  }

  const save = async (row, fields) => {
    setBusy(true)
    setToast('')
    try {
      await db.updateShared(C.paymentMethods, row.id, fields)
      await logAudit('payment_method.update', { id: row.id, ...fields }, profile)
      setToast(t('finSaved'))
      return true
    } catch (e) { setToast(`${t('finError')}: ${e?.message || e?.details || 'تعذر حفظ الهدية'}`); return false } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold text-white">{t('managePaymentMethods')}</h2>
        <p className="text-[11px] text-violet-300/50 mt-1">{t('paymentMethodsNote')}</p>
      </div>

      <div className={card + ' space-y-3'}>
        <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Landmark size={15} className="text-sky-300" /> {t('addPaymentMethod')}</h3>
        <Field label={t('finMethodPreset')}>
          <Select value="" onChange={(e) => pickPreset(e.target.value)}>
            <option value="">{t('finChoosePreset')}</option>
            {PAYMENT_METHOD_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{lang === 'ar' ? p.nameAr : p.nameEn}</option>
            ))}
          </Select>
        </Field>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('methodName')} (AR)`}><Input value={form.nameAr} onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))} /></Field>
          <Field label={`${t('methodName')} (EN)`}><Input value={form.nameEn} onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))} /></Field>
          <Field label={t('methodAccount')}><Input value={form.account} onChange={(e) => setForm((f) => ({ ...f, account: e.target.value }))} dir="ltr" placeholder="01000000000 / EG00…" /></Field>
          <Field label={t('finHolder')}><Input value={form.holder} onChange={(e) => setForm((f) => ({ ...f, holder: e.target.value }))} /></Field>
        </div>
        <ImageField label={t('finLogo')} value={form.logo} onChange={(v) => setForm((f) => ({ ...f, logo: v }))} />
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('methodInstructions')} (AR)`}><Input value={form.detailAr} onChange={(e) => setForm((f) => ({ ...f, detailAr: e.target.value }))} /></Field>
          <Field label={`${t('methodInstructions')} (EN)`}><Input value={form.detailEn} onChange={(e) => setForm((f) => ({ ...f, detailEn: e.target.value }))} /></Field>
        </div>
        <SaveBtn busy={busy} onClick={add} label={t('addPaymentMethod')} />
      </div>

      {loading ? <Loading /> : sorted.length === 0 ? (
        <Empty icon={Landmark} title={t('noPaymentMethods')} />
      ) : (
        <div className="grid gap-2">
          {sorted.map((m) => (
            <div key={m.id} className={`${card} ${m.hidden ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#151a2c] border border-white/10 overflow-hidden shrink-0 grid place-items-center">
                  {m.logo ? <img src={m.logo} alt="" className="w-full h-full object-contain" referrerPolicy="no-referrer" /> : <Landmark size={15} className="text-violet-300/30" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{lang === 'ar' ? (m.nameAr || m.nameEn) : (m.nameEn || m.nameAr)}</p>
                  <p className="text-[11px] text-violet-300/50 truncate" dir="ltr">{m.account || t('finNoAccount')}{m.holder ? ` · ${m.holder}` : ''}</p>
                </div>
                <Badge tone={m.hidden ? 'slate' : 'green'}>{m.hidden ? t('finHidden') : t('finShown')}</Badge>
              </div>
              <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                <button onClick={() => setEdit(m)} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-violet-200/80 hover:bg-white/10">
                  <Pencil size={12} /> {t('finEdit')}
                </button>
                <button
                  onClick={() => save(m, { hidden: !m.hidden })}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${m.hidden ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-violet-200/60'}`}
                >
                  {m.hidden ? <Eye size={12} /> : <EyeOff size={12} />} {m.hidden ? t('finActivate') : t('finPause')}
                </button>
                <MoveButtons
                  onUp={() => swapOrder(C.paymentMethods, sorted, m, -1)}
                  onDown={() => swapOrder(C.paymentMethods, sorted, m, +1)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {edit ? (
        <Modal open onClose={() => setEdit(null)} title={t('finEditMethod')}>
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={`${t('methodName')} (AR)`}><Input value={edit.nameAr || ''} onChange={(e) => setEdit((m) => ({ ...m, nameAr: e.target.value }))} /></Field>
              <Field label={`${t('methodName')} (EN)`}><Input value={edit.nameEn || ''} onChange={(e) => setEdit((m) => ({ ...m, nameEn: e.target.value }))} /></Field>
            </div>
            <Field label={t('methodAccount')}><Input value={edit.account || ''} onChange={(e) => setEdit((m) => ({ ...m, account: e.target.value }))} dir="ltr" /></Field>
            <Field label={t('finHolder')}><Input value={edit.holder || ''} onChange={(e) => setEdit((m) => ({ ...m, holder: e.target.value }))} /></Field>
            <ImageField label={t('finLogo')} value={edit.logo || ''} onChange={(v) => setEdit((m) => ({ ...m, logo: v }))} />
            <Field label={`${t('methodInstructions')} (AR)`}><Input value={edit.detailAr || ''} onChange={(e) => setEdit((m) => ({ ...m, detailAr: e.target.value }))} /></Field>
            <Field label={`${t('methodInstructions')} (EN)`}><Input value={edit.detailEn || ''} onChange={(e) => setEdit((m) => ({ ...m, detailEn: e.target.value }))} /></Field>
            <div className="flex gap-2 pt-1">
              <Btn
                className="flex-1"
                loading={busy}
                onClick={async () => {
                  const ok = await save(edit, {
                    nameAr: edit.nameAr || '',
                    nameEn: edit.nameEn || '',
                    account: edit.account || '',
                    holder: edit.holder || '',
                    logo: edit.logo || '',
                    detailAr: edit.detailAr || '',
                    detailEn: edit.detailEn || '',
                  })
                  if (ok) setEdit(null)
                }}
              >
                <Check size={14} /> {t('finSave')}
              </Btn>
              <Btn variant="soft" className="flex-1" onClick={() => setEdit(null)}>{t('cancel')}</Btn>
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast} />
    </div>
  )
}

// ── Gifts: pictures, prices, categories, order, availability ─
export function GiftsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.gifts, { limit: 100 })
  const { data: cats } = useSeeded(C.giftCategories, DEFAULT_GIFT_CATEGORIES)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ icon: '🎁', image: '', nameAr: '', nameEn: '', price: 10, category: '' })
  const [edit, setEdit] = useState(null)
  const [catForm, setCatForm] = useState({ nameAr: '', nameEn: '' })

  const gifts = (rows || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0))
  const categories = (cats || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0))
  const catName = (id) => {
    const c = categories.find((x) => x.id === id)
    return c ? (lang === 'ar' ? (c.nameAr || c.nameEn) : (c.nameEn || c.nameAr)) : ''
  }

  const addGift = async () => {
    if (!draft.nameAr && !draft.nameEn) { setToast(t('finError')); return }
    setBusy(true)
    setToast('')
    try {
      const id = `gift-${Date.now().toString(36)}`
      await db.insertShared(C.gifts, {
        icon: draft.icon || '🎁',
        image: draft.image || '',
        nameAr: draft.nameAr,
        nameEn: draft.nameEn,
        price: Number(draft.price) || 0,
        category: draft.category || null,
        hidden: false,
        order: (gifts.length ? Math.max(...gifts.map((g) => Number(g.order || 0))) : 0) + 1,
      }, id, { visibleTo: 'public', groupId: GROUP })
      await logAudit('gift.create', { id, nameAr: draft.nameAr }, profile)
      setDraft({ icon: '🎁', image: '', nameAr: '', nameEn: '', price: 10, category: '' })
      setAdding(false)
      setToast(t('finSaved'))
    } catch (e) { setToast(`${t('finError')}: ${e?.message || e?.details || 'تعذر إضافة الهدية'}`) } finally { setBusy(false) }
  }

  const saveGift = async (gift, fields) => {
    setBusy(true)
    setToast('')
    try {
      await db.updateShared(C.gifts, gift.id, fields)
      await logAudit('gift.update', { id: gift.id, ...fields }, profile)
      setToast(t('finSaved'))
      return true
    } catch { setToast(t('finError')); return false } finally { setBusy(false) }
  }

  const addCategory = async () => {
    if (!catForm.nameAr && !catForm.nameEn) { setToast(t('finError')); return }
    setBusy(true)
    try {
      const id = `gc-${Date.now().toString(36)}`
      await db.insertShared(C.giftCategories, {
        nameAr: catForm.nameAr,
        nameEn: catForm.nameEn,
        order: (categories.length ? Math.max(...categories.map((c) => Number(c.order || 0))) : 0) + 1,
        hidden: false,
      }, id, { visibleTo: 'public', groupId: GROUP })
      setCatForm({ nameAr: '', nameEn: '' })
      setToast(t('finSaved'))
    } catch { setToast(t('finError')) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold text-white">{t('manageGifts')}</h2>
        <p className="text-[11px] text-violet-300/50 mt-1">{t('finGiftsNote')}</p>
      </div>

      <div className={card + ' space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">{t('addGift')}</h3>
          <button onClick={() => setAdding((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 text-violet-200 px-2.5 py-1.5 text-[11px] font-semibold">
            <Plus size={12} /> {t('addGift')}
          </button>
        </div>
        {adding ? (
          <div className="space-y-2.5">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <Field label={t('giftIcon')}><Input value={draft.icon} onChange={(e) => setDraft((d) => ({ ...d, icon: e.target.value }))} /></Field>
              <Field label={t('giftPrice')}><Input type="number" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} /></Field>
              <Field label={`${t('giftName')} (AR)`}><Input value={draft.nameAr} onChange={(e) => setDraft((d) => ({ ...d, nameAr: e.target.value }))} /></Field>
              <Field label={`${t('giftName')} (EN)`}><Input value={draft.nameEn} onChange={(e) => setDraft((d) => ({ ...d, nameEn: e.target.value }))} /></Field>
            </div>
            <ImageField label={t('finGiftImageHint')} value={draft.image} onChange={(v) => setDraft((d) => ({ ...d, image: v }))} />
            <Field label={t('finCategory')}>
              <Select value={draft.category} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}>
                <option value="">{t('finNoCategory')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{lang === 'ar' ? (c.nameAr || c.nameEn) : (c.nameEn || c.nameAr)}</option>
                ))}
              </Select>
            </Field>
            <div className="flex gap-2">
              <SaveBtn busy={busy} onClick={addGift} label={t('addGift')} />
              <Btn variant="soft" onClick={() => setAdding(false)}>{t('cancel')}</Btn>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-violet-300/40">{t('finGiftsHint')}</p>
        )}
      </div>

      {loading ? <Loading /> : gifts.length === 0 ? (
        <Empty icon={Tag} title={t('finNoGifts')} />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {gifts.map((g) => (
            <div key={g.id} className={`${card} ${g.hidden ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-xl bg-[#151a2c] border border-white/10 grid place-items-center overflow-hidden shrink-0">
                  {g.image ? (
                    <img src={g.image} alt="" className="w-full h-full object-contain" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="text-2xl leading-none">{g.icon || '🎁'}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Coin value={g.price} className="text-[11px] text-amber-200" />
                    {g.category ? <span className="text-[10px] text-violet-300/50 truncate">· {catName(g.category)}</span> : null}
                  </div>
                </div>
                <Badge tone={g.hidden ? 'slate' : 'green'}>{g.hidden ? t('finHidden') : t('finShown')}</Badge>
              </div>
              <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                <button onClick={() => setEdit(g)} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-violet-200/80 hover:bg-white/10">
                  <Pencil size={12} /> {t('finEdit')}
                </button>
                <button
                  onClick={() => saveGift(g, { hidden: !g.hidden })}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${g.hidden ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-violet-200/60'}`}
                >
                  {g.hidden ? <Eye size={12} /> : <EyeOff size={12} />} {g.hidden ? t('finActivate') : t('finPause')}
                </button>
                <MoveButtons
                  onUp={() => swapOrder(C.gifts, gifts, g, -1)}
                  onDown={() => swapOrder(C.gifts, gifts, g, +1)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={card + ' space-y-3'}>
        <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Tag size={15} className="text-fuchsia-300" /> {t('finGiftCategories')}</h3>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('finCategory')} (AR)`}><Input value={catForm.nameAr} onChange={(e) => setCatForm((c) => ({ ...c, nameAr: e.target.value }))} /></Field>
          <Field label={`${t('finCategory')} (EN)`}><Input value={catForm.nameEn} onChange={(e) => setCatForm((c) => ({ ...c, nameEn: e.target.value }))} /></Field>
        </div>
        <SaveBtn busy={busy} onClick={addCategory} label={t('finAddCategory')} />
        {categories.length === 0 ? (
          <p className="text-[11px] text-violet-300/40">{t('finNoCategories')}</p>
        ) : (
          <div className="grid gap-1.5">
            {categories.map((c) => (
              <div key={c.id} className="rounded-xl bg-[#0b0e18] border border-white/5 px-2.5 py-2 flex items-center gap-2">
                <p className={`text-[12px] flex-1 min-w-0 truncate ${c.hidden ? 'text-violet-200/40' : 'text-white'}`}>
                  {lang === 'ar' ? (c.nameAr || c.nameEn) : (c.nameEn || c.nameAr)}
                </p>
                <span className="text-[10px] text-violet-300/40">{gifts.filter((g) => g.category === c.id).length}</span>
                <button
                  onClick={() => db.updateShared(C.giftCategories, c.id, { hidden: !c.hidden }).catch(() => setToast(t('finError')))}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold ${c.hidden ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-violet-200/60'}`}
                >
                  {c.hidden ? t('finActivate') : t('finPause')}
                </button>
                <MoveButtons
                  onUp={() => swapOrder(C.giftCategories, categories, c, -1)}
                  onDown={() => swapOrder(C.giftCategories, categories, c, +1)}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {edit ? (
        <Modal open onClose={() => setEdit(null)} title={t('finEditGift')}>
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t('giftIcon')}><Input value={edit.icon || ''} onChange={(e) => setEdit((g) => ({ ...g, icon: e.target.value }))} /></Field>
              <Field label={t('giftPrice')}><Input type="number" value={edit.price ?? 0} onChange={(e) => setEdit((g) => ({ ...g, price: e.target.value }))} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={`${t('giftName')} (AR)`}><Input value={edit.nameAr || ''} onChange={(e) => setEdit((g) => ({ ...g, nameAr: e.target.value }))} /></Field>
              <Field label={`${t('giftName')} (EN)`}><Input value={edit.nameEn || ''} onChange={(e) => setEdit((g) => ({ ...g, nameEn: e.target.value }))} /></Field>
            </div>
            <ImageField label={t('finGiftImageHint')} value={edit.image || ''} onChange={(v) => setEdit((g) => ({ ...g, image: v }))} />
            <Field label={t('finCategory')}>
              <Select value={edit.category || ''} onChange={(e) => setEdit((g) => ({ ...g, category: e.target.value }))}>
                <option value="">{t('finNoCategory')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{lang === 'ar' ? (c.nameAr || c.nameEn) : (c.nameEn || c.nameAr)}</option>
                ))}
              </Select>
            </Field>
            <div className="flex gap-2 pt-1">
              <Btn
                className="flex-1"
                loading={busy}
                onClick={async () => {
                  const ok = await saveGift(edit, {
                    icon: edit.icon || '🎁',
                    image: edit.image || '',
                    nameAr: edit.nameAr || '',
                    nameEn: edit.nameEn || '',
                    price: Number(edit.price) || 0,
                    category: edit.category || null,
                  })
                  if (ok) setEdit(null)
                }}
              >
                <Check size={14} /> {t('finSave')}
              </Btn>
              <Btn variant="soft" className="flex-1" onClick={() => setEdit(null)}>{t('cancel')}</Btn>
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast} />
    </div>
  )
}
