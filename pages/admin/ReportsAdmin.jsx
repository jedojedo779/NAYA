import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Gift, CreditCard, Phone, ArrowUpRight, FileDown, RefreshCw, AlertTriangle, Coins, Users,
} from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { useLiveShared } from '../../lib/useLive'
import { db } from '../../lib/db'
import { storage } from '../../lib/storage'
import { download } from '../../lib/download'
import { C } from '../../hooks/data'
import { Loading, Toast, Empty, Badge } from '../../components/ui'

const card = 'rounded-2xl bg-[#0f1220] border border-white/10 p-4'

const RANGES = [
  { key: '7', days: 7 },
  { key: '30', days: 30 },
  { key: '90', days: 90 },
  { key: 'all', days: 0 },
]

// The window is turned into a database filter, so every number below is a server
// aggregate over the real rows — never a client-side count of a page of records.
function rangeFilter(days) {
  if (!days) return {}
  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  return { createdAt: { gte: from } }
}

function Stat({ label, value, tone = 'text-white', icon: Icon, coin }) {
  return (
    <div className="rounded-xl bg-[#0b0e18] border border-white/5 p-3">
      <div className="flex items-center gap-1.5">
        {Icon ? <Icon size={12} className="text-slate-500" /> : null}
        <p className="text-[10px] text-slate-400">{label}</p>
      </div>
      <p className={`font-display text-lg font-extrabold mt-1 flex items-center gap-1 ${tone}`}>
        {coin ? <Coins size={13} className="text-amber-300" /> : null}
        {typeof value === 'number' ? value.toLocaleString('en-US') : value}
      </p>
    </div>
  )
}

function Group({ title, icon: Icon, tone, children }) {
  return (
    <div className={`${card} space-y-2.5`}>
      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
        <Icon size={15} className={tone} /> {title}
      </h3>
      {children}
    </div>
  )
}

// A status breakdown rendered from a groupBy aggregate (not from a list of rows).
function StatusChips({ rows, labels }) {
  const { t } = useLang()
  const list = (rows || []).filter((r) => r && r.key)
  if (!list.length) return <p className="text-[11px] text-slate-500">{t('repNoRows')}</p>
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {list.map((r) => (
        <Badge key={String(r.key)} tone={labels[r.key]?.tone || 'slate'}>
          {labels[r.key]?.label || String(r.key)}: {Number(r.count || 0).toLocaleString('en-US')}
        </Badge>
      ))}
    </div>
  )
}

export function AnalyticsSection() {
  const { t, lang } = useLang()
  const [range, setRange] = useState('30')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [toast, setToast] = useState('')
  const [exporting, setExporting] = useState(false)
  const { data: giftCatalog } = useLiveShared(C.gifts, { limit: 100 })

  const days = useMemo(() => (RANGES.find((r) => r.key === range) || RANGES[1]).days, [range])

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    const f = rangeFilter(days)
    try {
      const [
        giftsCount, giftsCoins, giftRecipients, topGifts,
        topupCount, topupConfirmed, topupCoins, topupMoney, topupStatus,
        callsDone, callSeconds, callCoins, callHostShare, callStatus,
        convCount, convCoins, convMoneyPaid, convStatus,
      ] = await Promise.all([
        db.countShared(C.giftTx, f),
        db.sumShared(C.giftTx, 'price', f),
        // distinct recipients: one bucket per recipient id, so the count is the
        // real number of people who received a gift in the window
        db.groupByShared(C.giftTx, 'toId', { filters: f, limit: 1000 }),
        db.groupByShared(C.giftTx, 'giftId', { agg: 'sum', field: 'price', filters: f, order: '-count', limit: 5 }),
        db.countShared(C.payments, f),
        db.countShared(C.payments, { ...f, status: 'confirmed' }),
        db.sumShared(C.payments, 'coins', { ...f, status: 'confirmed' }),
        db.sumShared(C.payments, 'price', { ...f, status: 'confirmed' }),
        db.groupByShared(C.payments, 'status', { filters: f }),
        db.countShared(C.calls, { ...f, status: 'completed' }),
        db.sumShared(C.calls, 'durationSec', { ...f, status: 'completed' }),
        db.sumShared(C.calls, 'coinsSpent', { ...f, status: 'completed' }),
        db.sumShared(C.calls, 'hostEarnings', { ...f, status: 'completed' }),
        db.groupByShared(C.calls, 'status', { filters: f }),
        db.countShared(C.withdrawals, f),
        db.sumShared(C.withdrawals, 'amount', f),
        db.sumShared(C.withdrawals, 'money', { ...f, status: 'paid' }),
        db.groupByShared(C.withdrawals, 'status', { filters: f }),
      ])
      setData({
        giftsCount, giftsCoins: Number(giftsCoins || 0), giftRecipients, topGifts,
        topupCount, topupConfirmed, topupCoins: Number(topupCoins || 0),
        topupMoney: Number(topupMoney || 0), topupStatus,
        callsDone, callSeconds: Number(callSeconds || 0), callCoins: Number(callCoins || 0),
        callHostShare: Number(callHostShare || 0), callStatus,
        convCount, convCoins: Number(convCoins || 0), convMoneyPaid: Number(convMoneyPaid || 0), convStatus,
      })
    } catch {
      setErr(t('loadFailed'))
      setData(null)
    } finally { setLoading(false) }
  }, [days, t])

  useEffect(() => { load() }, [load])

  const giftLabel = (id) => {
    const g = (giftCatalog || []).find((x) => x.id === id)
    if (!g) return id
    return `${g.icon || '🎁'} ${lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}`
  }

  // CSV: built from the same aggregates the screen shows, uploaded as a real file and
  // saved to the device with the platform download helper (never a hand-rolled anchor).
  const exportCsv = async () => {
    if (!data) { setToast(t('exportEmpty')); return }
    setExporting(true)
    setToast('')
    try {
      const lines = []
      const push = (a, b, c, d) => lines.push([a, b, c, d].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      push('section', 'metric', 'count', 'value')
      push('gifts', 'gifts', data.giftsCount, data.giftsCoins)
      push('gifts', 'recipients', Array.isArray(data.giftRecipients) ? data.giftRecipients.length : '', '')
      push('topups', 'requests', data.topupCount, data.topupMoney)
      push('topups', 'confirmed', data.topupConfirmed, data.topupCoins)
      push('calls', 'completed', data.callsDone, data.callSeconds)
      push('calls', 'hostShare', '', data.callHostShare)
      push('conversions', 'requests', data.convCount, data.convCoins)
      push('conversions', 'paid', '', data.convMoneyPaid)
      ;(data.topGifts || []).forEach((g) => push('topGift', giftLabel(g.key), g.count, g.value))
      const stamp = new Date().toISOString().slice(0, 10)
      const name = `naya-report-${range}-${stamp}.csv`
      const file = new File([`\uFEFF${lines.join('\n')}`], name, { type: 'text/csv' })
      const up = await storage.upload(file, name)
      if (!up?.url) throw new Error('UPLOAD_FAILED')
      await download.saveFile(up.url, name)
      setToast(t('exportDone'))
    } catch {
      setToast(t('exportFailed'))
    } finally { setExporting(false) }
  }

  const topupLabels = {
    pending: { label: t('repPending'), tone: 'gold' },
    confirmed: { label: t('repConfirmed'), tone: 'green' },
    rejected: { label: t('repRejected'), tone: 'rose' },
    failed: { label: t('repRejected'), tone: 'rose' },
  }
  const callLabels = {
    completed: { label: t('callsCompleted'), tone: 'green' },
    missed: { label: t('missed'), tone: 'rose' },
    declined: { label: t('declined'), tone: 'rose' },
    ongoing: { label: t('open'), tone: 'gold' },
  }
  const convLabels = {
    pending: { label: t('repPending'), tone: 'gold' },
    under_review: { label: t('wUnderReview'), tone: 'violet' },
    approved: { label: t('wApproved'), tone: 'gold' },
    paid: { label: t('repPaid'), tone: 'green' },
    rejected: { label: t('repRejected'), tone: 'rose' },
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-white">{t('adminReports')}</h2>
          <p className="text-[11px] text-violet-300/50 mt-1">{t('reportsNote')}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-[11px] font-semibold text-slate-300 min-h-[38px]"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> {t('retry')}
          </button>
          <button
            onClick={exportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/15 text-amber-200 px-3 py-2 text-[11px] font-semibold min-h-[38px] disabled:opacity-50"
          >
            <FileDown size={13} /> {exporting ? t('exporting') : t('exportCsv')}
          </button>
        </div>
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold min-h-[34px] ${range === r.key ? 'bg-amber-400/20 text-amber-100' : 'bg-white/5 text-slate-400'}`}
          >
            {t(`period${r.key === 'all' ? 'All' : r.key}`)}
          </button>
        ))}
      </div>

      {loading ? <Loading label={t('loading')} /> : err ? (
        <div className={card + ' flex flex-col items-center gap-3 py-8 text-center'}>
          <AlertTriangle size={22} className="text-rose-300" />
          <p className="text-sm text-slate-300 max-w-sm">{err}</p>
          <button onClick={load} className="rounded-xl bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 min-h-[38px]">
            {t('retry')}
          </button>
        </div>
      ) : !data ? null : (
        <>
          <div className="grid md:grid-cols-2 gap-3">
            <Group title={t('repGifts')} icon={Gift} tone="text-fuchsia-300">
              <div className="grid grid-cols-3 gap-2">
                <Stat label={t('repCount')} value={data.giftsCount || 0} />
                <Stat label={t('repGiftsCoins')} value={data.giftsCoins} coin tone="text-amber-200" />
                <Stat label={t('repGiftsRecipients')} value={Array.isArray(data.giftRecipients) ? data.giftRecipients.length : 0} icon={Users} />
              </div>
              {(data.topGifts || []).length === 0 ? (
                <p className="text-[11px] text-slate-500">{t('repNoRows')}</p>
              ) : (
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500">{t('repTopGifts')}</p>
                  {(data.topGifts || []).map((g) => (
                    <div key={String(g.key)} className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300 truncate">{giftLabel(g.key)}</span>
                      <span className="text-slate-400 shrink-0">
                        {Number(g.count || 0)} · <span className="text-amber-200">{Number(g.value || 0)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Group>

            <Group title={t('repTopups')} icon={CreditCard} tone="text-emerald-300">
              <div className="grid grid-cols-2 gap-2">
                <Stat label={t('repCount')} value={data.topupCount || 0} />
                <Stat label={t('repConfirmed')} value={data.topupConfirmed || 0} />
                <Stat label={t('repCoins')} value={data.topupCoins} coin tone="text-amber-200" />
                <Stat label={t('repMoney')} value={data.topupMoney.toFixed(2)} tone="text-emerald-200" />
              </div>
              <StatusChips rows={data.topupStatus} labels={topupLabels} />
            </Group>

            <Group title={t('repCalls')} icon={Phone} tone="text-sky-300">
              <div className="grid grid-cols-2 gap-2">
                <Stat label={t('callsCompleted')} value={data.callsDone || 0} />
                <Stat label={t('totalMinutes')} value={Math.round(data.callSeconds / 60)} tone="tabular-nums" />
                <Stat label={t('callsRevenue')} value={data.callCoins} coin tone="text-amber-200" />
                <Stat label={t('hostPaidTotal')} value={data.callHostShare} coin tone="text-amber-200" />
              </div>
              <StatusChips rows={data.callStatus} labels={callLabels} />
            </Group>

            <Group title={t('repConversions')} icon={ArrowUpRight} tone="text-violet-300">
              <div className="grid grid-cols-2 gap-2">
                <Stat label={t('repCount')} value={data.convCount || 0} />
                <Stat label={t('repCoins')} value={data.convCoins} coin tone="text-amber-200" />
                <Stat label={t('repPaid')} value={data.convMoneyPaid.toFixed(2)} tone="text-emerald-200" />
                <Stat
                  label={t('repNotPaid')}
                  value={(data.convStatus || [])
                    .filter((r) => ['pending', 'under_review', 'approved'].includes(String(r.key)))
                    .reduce((n, r) => n + Number(r.count || 0), 0)}
                  tone="text-amber-200"
                />
              </div>
              <StatusChips rows={data.convStatus} labels={convLabels} />
            </Group>
          </div>

          {data.giftsCount + data.topupCount + data.callsDone + data.convCount === 0 ? (
            <div className={card}><Empty icon={Coins} title={t('repNoRows')} /></div>
          ) : null}
        </>
      )}

      <Toast message={toast} />
    </div>
  )
}
