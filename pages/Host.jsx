import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Crown, Check, Wallet, ArrowUpRight, Clock, Video, Star, Info, PhoneIncoming,
  PhoneMissed, Gift, TrendingUp, CheckCircle2, User, Timer, Ban,
} from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client.js'
import {
  C, COUNTRIES, getWallet, loadSettings, logAudit, fmtDate, fmtDuration,
} from '../hooks/data'
import { requestConversion, isApprovedHost } from '../hooks/redeem'
import { Card, Btn, Field, Input, Select, Badge, Coin, Loading, Toast, Empty, Avatar } from '../components/ui'

export default function Host({ profile }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const me = auth.getCurrentUser()
  const [app, setApp] = useState(null)
  const [host, setHost] = useState(null)
  const [wallet, setWallet] = useState({ balance: 0, earnings: 0 })
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [err, setErr] = useState('')
  // the host's own numbers for the period they pick — server aggregates, exact
  const [period, setPeriod] = useState('30')
  const [periodStats, setPeriodStats] = useState(null)
  const [periodErr, setPeriodErr] = useState('')
  // the server's own answer on conversion eligibility, re-read on every load
  const [eligible, setEligible] = useState(false)
  const { data: withdrawRows } = useLiveShared(C.withdrawals, { limit: 100, order: '-createdAt' })
  const { data: callRows } = useLiveShared(C.calls, { limit: 200, order: '-createdAt' })
  const { data: giftRows } = useLiveShared(C.giftTx, { limit: 200, order: '-createdAt' })
  const { data: ledgerRows } = useLiveShared(C.ledger, { limit: 400, order: '-createdAt' })

  const load = async () => {
    if (!me) return
    setLoading(true)
    try {
      const [a, h, st, w, s] = await Promise.all([
        db.getShared(C.hostApps, me.id).catch(() => null),
        db.getShared(C.hostProfiles, me.id).catch(() => null),
        db.getShared(C.hostStatus, me.id).catch(() => null),
        getWallet(me.id),
        loadSettings(),
      ])
      setApp(a)
      setHost(h ? { ...h, available: st ? !!st.available : !!h.available } : h)
      setWallet(w); setSettings(s)
      setErr('')
      setEligible(await isApprovedHost(me.id))
    } catch {
      setErr(t('loadFailed'))
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [me?.id])

  const withdrawals = useMemo(
    () => (withdrawRows || []).filter((r) => r.hostId === me?.id),
    [withdrawRows, me?.id],
  )
  // every finished call this account was paid for
  const myCalls = useMemo(
    () => (callRows || []).filter((c) => c.calleeId === me?.id && c.status === 'completed'),
    [callRows, me?.id],
  )
  const missedCalls = useMemo(
    () => (callRows || []).filter((c) => c.calleeId === me?.id && (c.status === 'missed' || c.status === 'declined')),
    [callRows, me?.id],
  )
  // gifts that landed on this account
  const receivedGifts = useMemo(
    () => (giftRows || []).filter((g) => g.toId === me?.id),
    [giftRows, me?.id],
  )
  // coins earned, split the way they actually arrived
  const fromCalls = useMemo(
    () => (ledgerRows || []).filter((l) => l.userId === me?.id && l.kind === 'call_earning')
      .reduce((n, l) => n + Number(l.amount || 0), 0),
    [ledgerRows, me?.id],
  )
  const fromGifts = useMemo(
    () => (ledgerRows || []).filter((l) => l.userId === me?.id && l.kind === 'gift_received')
      .reduce((n, l) => n + Number(l.amount || 0), 0),
    [ledgerRows, me?.id],
  )
  const giftsSentCount = useMemo(
    () => (ledgerRows || []).filter((l) => l.userId === me?.id && l.kind === 'gift_sent').length,
    [ledgerRows, me?.id],
  )
  const paidOut = useMemo(
    () => withdrawals.filter((w) => w.status === 'paid')
      .reduce((n, w) => n + Number(w.amount || 0), 0),
    [withdrawals],
  )
  const pendingOut = useMemo(
    () => withdrawals.filter((w) => w.status === 'pending' || w.status === 'under_review' || w.status === 'approved')
      .reduce((n, w) => n + Number(w.amount || 0), 0),
    [withdrawals],
  )
  const topGift = useMemo(() => {
    const counts = new Map()
    receivedGifts.forEach((g) => {
      const key = g.giftId || g.icon || 'g'
      const label = lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)
      const prev = counts.get(key) || { label: label || '🎁', icon: g.icon || '🎁', image: g.image || '', n: 0 }
      counts.set(key, { ...prev, n: prev.n + 1 })
    })
    return [...counts.values()].sort((a, b) => b.n - a.n)[0] || null
  }, [receivedGifts, lang])
  const avgDuration = myCalls.length
    ? Math.round(myCalls.reduce((n, c) => n + Number(c.durationSec || 0), 0) / myCalls.length)
    : 0

  // period totals straight from the database (sums / counts over the real rows), so
  // they stay exact even when the on-screen call list is capped
  useEffect(() => {
    if (!me?.id) return
    let live = true
    const days = period === 'all' ? 0 : Number(period) || 30
    const stamps = days ? { createdAt: { gte: new Date(Date.now() - days * 86400000).toISOString() } } : {}
    const run = async () => {
      setPeriodErr('')
      try {
        const [callsDone, seconds, callCoins, giftsCount, giftCoins] = await Promise.all([
          db.countShared(C.calls, { calleeId: me.id, status: 'completed', ...stamps }),
          db.sumShared(C.calls, 'durationSec', { calleeId: me.id, status: 'completed', ...stamps }),
          db.sumShared(C.calls, 'hostEarnings', { calleeId: me.id, status: 'completed', ...stamps }),
          db.countShared(C.giftTx, { toId: me.id, ...stamps }),
          db.sumShared(C.giftTx, 'hostShare', { toId: me.id, ...stamps }),
        ])
        if (!live) return
        setPeriodStats({
          callsDone: Number(callsDone || 0),
          seconds: Number(seconds || 0),
          callCoins: Number(callCoins || 0),
          giftsCount: Number(giftsCount || 0),
          giftCoins: Number(giftCoins || 0),
        })
      } catch {
        if (!live) return
        setPeriodStats(null)
        setPeriodErr(t('loadFailed'))
      }
    }
    run()
    return () => { live = false }
  }, [me?.id, period, t])

  const toggleAvailability = async () => {
    const next = !host.available
    setHost((h) => ({ ...h, available: next }))
    try {
      const { error } = await supabase.rpc('naya_set_host_availability', { p_available: next })
      if (error) throw error
      await logAudit('host.availability', { hostId: me.id, available: next })
    } catch {
      setHost((h) => ({ ...h, available: !next }))
      setToast(t('error'))
    }
  }

  if (loading) return <Loading label={t('loading')} />

  if (err && !host) {
    return (
      <div className="max-w-xl mx-auto">
        <Card className="text-center">
          <p className="text-sm text-rose-200">{err}</p>
          <Btn variant="soft" className="mt-3" onClick={load}>{t('retry')}</Btn>
        </Card>
      </div>
    )
  }

  if (!host) {
    if (app && app.status === 'pending') {
      return (
        <div className="max-w-xl mx-auto space-y-3">
          <Card className="text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-400/15 grid place-items-center mx-auto">
              <Clock size={24} className="text-amber-300" />
            </div>
            <h1 className="font-display text-xl font-extrabold text-white mt-3">{t('applicationPending')}</h1>
            <p className="text-xs text-violet-200/60 mt-1.5">{t('applicationSent')}</p>
            <Badge tone="gold">{t('hostApplication')}</Badge>
          </Card>
        </div>
      )
    }
    if (app && app.status === 'more_info') {
      return <HostForm profile={profile} existing={app} moreInfo onDone={load} />
    }
    if (app && app.status === 'rejected') {
      return (
        <div className="max-w-xl mx-auto space-y-3">
          <Card className="text-center">
            <h1 className="font-display text-xl font-extrabold text-white">{t('applicationRejected')}</h1>
            {app.adminNote ? <p className="text-xs text-rose-200/80 mt-2">{app.adminNote}</p> : null}
          </Card>
          <HostForm profile={profile} onDone={load} />
        </div>
      )
    }
    return <HostForm profile={profile} onDone={load} />
  }

  const available = host.available
  const approved = !app || app.status === 'approved' || app.status === 'active'
  // an admin can pause a host without disabling the account: the record says so and
  // the conversion role is gone, so reception and conversions both stop
  const stopped = !!host.suspended

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* host identity — the professional header of the dashboard */}
      <Card className="!p-0 overflow-hidden">
        <div className="h-20 bg-gradient-to-br from-amber-400/25 via-fuchsia-500/20 to-violet-600/25 relative">
          <div className="absolute inset-0 opacity-40 naya-glow" />
        </div>
        <div className="px-4 pb-4 -mt-9">
          <div className="flex flex-wrap items-end gap-3">
            <Avatar src={profile?.avatarUrl} name={profile?.displayName} size={70} ring />
            <div className="flex-1 min-w-0 pb-0.5">
              <h1 className="font-display text-xl font-extrabold text-white truncate">{profile?.displayName || '—'}</h1>
              <p className="text-[11px] text-violet-300/60 truncate" dir="ltr">@{profile?.username}</p>
            </div>
            <button
              onClick={toggleAvailability}
              disabled={stopped}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold min-h-[40px] transition disabled:opacity-40 ${available ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'naya-soft text-violet-200'}`}
            >
              {available ? t('availableNow') : t('unavailable')}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={stopped ? 'rose' : approved ? 'gold' : 'violet'}>
              <Crown size={10} /> {stopped ? t('hostStoppedBadge') : approved ? t('hostApproved') : t('hostApplication')}
            </Badge>
            {host.rating ? <Badge tone="slate"><Star size={10} /> {host.rating}</Badge> : null}
            <Badge tone="slate"><Video size={10} /> {host.priceVideo ?? settings?.videoRate ?? 0} {t('coins')}/{t('minuteShort')}</Badge>
            {app?.createdAt ? <Badge tone="slate">{t('hostSince')} {fmtDate(app.createdAt, lang)}</Badge> : null}
            <button
              onClick={() => navigate(`/u/${me.id}`)}
              className="ms-auto inline-flex items-center gap-1.5 rounded-xl naya-soft px-3 py-1.5 text-[11px] font-bold text-violet-100 min-h-[34px]"
            >
              <User size={12} /> {t('viewPublicProfile')}
            </button>
          </div>
        </div>
      </Card>

      {stopped ? (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-3 flex items-start gap-2">
          <Ban size={15} className="text-rose-300 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-rose-100/80">{t('hostSuspendedNotice')}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Card>
          <p className="text-xs text-violet-200/60">{t('withdrawable')}</p>
          <p className="font-display text-2xl font-extrabold naya-gold mt-1">{wallet.earnings.toLocaleString('en-US')}</p>
          <p className="text-[11px] text-violet-300/40 mt-1">{t('coins')}</p>
        </Card>
        <Card>
          <p className="text-xs text-violet-200/60">{t('callsCount')}</p>
          <p className="font-display text-2xl font-extrabold text-white mt-1">{myCalls.length}</p>
          <p className="text-[11px] text-violet-300/40 mt-1">{t('completed')}</p>
        </Card>
        <Card>
          <p className="text-xs text-violet-200/60">{t('averageCall')}</p>
          <p className="font-display text-2xl font-extrabold text-white mt-1 tabular-nums">{avgDuration ? fmtDuration(avgDuration) : '—'}</p>
          <p className="text-[11px] text-violet-300/40 mt-1">{t('minutes')}</p>
        </Card>
        <Card>
          <p className="text-xs text-violet-200/60">{t('rating')}</p>
          <p className="font-display text-2xl font-extrabold text-amber-200 mt-1 flex items-center gap-1">
            {host.rating || '—'} <Star size={14} />
          </p>
          <p className="text-[11px] text-violet-300/40 mt-1">{available ? t('availableForCalls') : t('notAvailableForCalls')}</p>
        </Card>
      </div>

      {/* period totals: server aggregates for the range the host picks */}
      <Card>
        <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp size={15} className="text-emerald-300" /> {t('myPeriodStats')}
          </h3>
          <div className="flex gap-1">
            {[['7', t('period7')], ['30', t('period30')], ['all', t('periodAll')]].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setPeriod(k)}
                className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold min-h-[32px] ${period === k ? 'bg-amber-400/20 text-amber-100' : 'bg-white/5 text-violet-200/60'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {periodErr ? (
          <p className="text-[11px] text-rose-200">{periodErr}</p>
        ) : periodStats ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Mini label={t('callsCompleted')} value={periodStats.callsDone} />
            <Mini label={t('totalMinutes')} value={Math.round(periodStats.seconds / 60)} />
            <Mini label={t('earningsFromCalls')} value={periodStats.callCoins} />
            <Mini label={t('giftsReceivedCount')} value={periodStats.giftsCount} />
          </div>
        ) : (
          <Loading />
        )}
      </Card>

      <div className="grid md:grid-cols-2 gap-3">
        {/* where the coins came from */}
        <Card>
          <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
            <TrendingUp size={15} className="text-emerald-300" /> {t('earningsBreakdown')}
          </h3>
          <div className="space-y-2">
            <Row label={t('earningsFromCalls')} value={<Coin value={fromCalls} className="text-amber-200 text-xs" />} />
            <Row label={t('earningsFromGifts')} value={<Coin value={fromGifts} className="text-fuchsia-200 text-xs" />} />
            <Row label={t('earningsPaidOut')} value={<Coin value={paidOut} className="text-emerald-200 text-xs" />} />
            <Row label={t('earningsPending')} value={<Coin value={pendingOut} className="text-violet-200 text-xs" />} last />
          </div>
        </Card>

        {/* what arrived as gifts */}
        <Card>
          <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
            <Gift size={15} className="text-fuchsia-300" /> {t('giftsReceived')}
          </h3>
          <div className="grid grid-cols-3 gap-2 mb-3">
            <Mini label={t('giftsReceivedCount')} value={receivedGifts.length} />
            <Mini label={t('giftsSentCount')} value={giftsSentCount} />
            <Mini label={t('topGift')} value={topGift ? `${topGift.icon} ${topGift.n}` : '—'} />
          </div>
          {receivedGifts.length === 0 ? (
            <p className="text-[11px] text-violet-300/45">{t('noGiftsYet')}</p>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {receivedGifts.slice(0, 12).map((g) => (
                <div key={g.id} className="shrink-0 w-14 rounded-xl naya-soft py-2 text-center" title={g.fromName || ''}>
                  {g.image ? (
                    <img src={g.image} alt="" className="w-7 h-7 object-contain mx-auto" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="text-xl leading-none">{g.icon || '🎁'}</div>
                  )}
                  <p className="text-[9px] text-violet-200/50 truncate mt-1 px-1">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <h3 className="text-sm font-bold text-white mb-3">{t('hostPricing')}</h3>
        <div className="grid gap-2.5">
          <div className="rounded-xl naya-soft px-3.5 py-3 flex items-center justify-between">
            <span className="text-xs text-violet-200/70 flex items-center gap-1.5"><Video size={13} /> {t('videoPriceLabel')}</span>
            <Coin value={host.priceVideo ?? settings?.videoRate ?? 0} className="text-amber-200 text-sm" />
          </div>
        </div>
        <p className="text-[11px] text-violet-300/40 mt-2">{t('onlyOwnerPricing')}</p>
      </Card>

      {/* availability settings */}
      <Card>
        <h3 className="text-sm font-bold text-white mb-3">{t('availabilitySettings')}</h3>
        <button
          onClick={toggleAvailability}
          disabled={stopped}
          className="w-full flex items-center justify-between rounded-xl border border-violet-500/15 px-3.5 py-3 text-sm text-violet-100/85 disabled:opacity-40"
        >
          <span className="flex items-center gap-2">
            {available ? <CheckCircle2 size={15} className="text-emerald-300" /> : <Ban size={15} className="text-violet-300/50" />}
            {t('acceptVideoCalls')}
          </span>
          <span className={`w-10 h-6 rounded-full p-0.5 transition ${available ? 'bg-emerald-500' : 'bg-white/10'}`}>
            <span className={`block w-5 h-5 rounded-full bg-white transition ${available ? (lang === 'ar' ? '-translate-x-4' : 'translate-x-4') : ''}`} />
          </span>
        </button>
        <p className="text-[11px] text-violet-300/40 mt-2 leading-relaxed">{t('availabilityHint')}</p>
      </Card>

      {/* the call log behind the earnings */}
      <section>
        <h3 className="font-display font-bold text-white mb-3 flex items-center gap-2">
          <Video size={16} className="text-violet-300" /> {t('callLog')}
        </h3>
        {myCalls.length === 0 && missedCalls.length === 0 ? (
          <Card><Empty icon={Video} title={t('noCallsYet')} /></Card>
        ) : (
          <div className="space-y-2">
            {[...myCalls, ...missedCalls].slice(0, 20).map((c) => {
              const ok = c.status === 'completed'
              const Icon = ok ? PhoneIncoming : c.status === 'missed' ? PhoneMissed : Clock
              return (
                <div key={c.id} className="naya-card p-3.5 flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${ok ? 'bg-emerald-500/15' : 'bg-rose-500/10'}`}>
                    <Icon size={15} className={ok ? 'text-emerald-300' : 'text-rose-300'} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{c.callerName || t('user')}</p>
                    <p className="text-[11px] text-violet-300/50 flex items-center gap-1.5 flex-wrap">
                      <span>{ok ? t('completed') : c.status === 'missed' ? t('missed') : t('declined')}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1"><Timer size={10} /> {fmtDuration(c.durationSec || 0)}</span>
                      <span>·</span>
                      <span>{fmtDate(c.createdAt, lang)}</span>
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-[10px] text-violet-300/40">{t('earnedLabel')}</p>
                    <p className="text-[11px] text-amber-200 flex items-center justify-end gap-0.5">
                      +<Coin value={c.hostEarnings || 0} />
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <WithdrawalSection
        wallet={wallet}
        settings={settings}
        withdrawals={withdrawals}
        me={me}
        profile={profile}
        onDone={load}
        toast={setToast}
        canConvert={eligible && !stopped}
      />

      <Toast message={toast} />
    </div>
  )
}

function Row({ label, value, last }) {
  return (
    <div className={`flex items-center justify-between py-1.5 ${last ? '' : 'border-b border-violet-500/10'}`}>
      <span className="text-[11px] text-violet-200/70">{label}</span>
      {value}
    </div>
  )
}

function Mini({ label, value }) {
  return (
    <div className="rounded-xl bg-[#120d22] border border-violet-500/15 p-2.5 text-center">
      <p className="font-display font-extrabold text-white text-base truncate">{value}</p>
      <p className="text-[9px] text-violet-300/50 truncate mt-0.5">{label}</p>
    </div>
  )
}

function HostForm({ profile, existing, moreInfo = false, onDone }) {
  const { t } = useLang()
  const me = auth.getCurrentUser()
  const [form, setForm] = useState({
    fullName: existing?.fullName || profile?.displayName || '',
    country: existing?.country || profile?.country || COUNTRIES[0],
    age: existing?.age || profile?.age || '',
    payoutMethod: existing?.payoutMethod || 'bank',
    payoutAccount: existing?.payoutAccount || '',
    bio: existing?.bio || '',
  })
  const [terms, setTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async () => {
    setErr('')
    if (!form.fullName.trim()) return setErr(t('nameRequired'))
    if (Number(form.age) < 18) return setErr(t('mustBeAdult'))
    if (!terms && !existing) return setErr(t('mustAcceptTerms'))
    setBusy(true)
    try {
      const payload = {
        fullName: form.fullName,
        country: form.country,
        age: Number(form.age) || null,
        payoutMethod: form.payoutMethod,
        payoutAccount: form.payoutAccount,
        bio: form.bio,
        termsAccepted: true,
      }
      const { error } = await supabase.rpc('naya_submit_host_application', { p_payload: payload })
      if (error) throw error
      await logAudit('host.apply', { userId: me.id })
      onDone?.()
    } catch (e) {
      setErr(t('error'))
    } finally { setBusy(false) }
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <Card>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300/25 to-violet-500/20 grid place-items-center">
            <Crown size={22} className="text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-xl font-extrabold text-white">{t('hostTitle')}</h1>
            <p className="text-[11px] text-violet-200/55">{t('hostIntro')}</p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3.5">
        <h2 className="text-sm font-bold text-white">{t('hostApplication')}</h2>
        {moreInfo ? <p className="text-[11px] text-amber-200 bg-amber-400/10 rounded-lg px-3 py-2">{t('applicationMoreInfo')}</p> : null}
        <Field label={t('displayName')}><Input value={form.fullName} onChange={set('fullName')} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('country')}>
            <Select value={form.country} onChange={set('country')}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label={t('age')}><Input type="number" min={18} value={form.age} onChange={set('age')} /></Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t('payoutMethod')}>
            <Select value={form.payoutMethod} onChange={set('payoutMethod')}>
              <option value="bank">Bank</option>
              <option value="paypal">PayPal</option>
              <option value="wallet">Wallet</option>
            </Select>
          </Field>
          <Field label={t('withdrawalAccount')}>
            <Input value={form.payoutAccount} onChange={set('payoutAccount')} dir="ltr" />
          </Field>
        </div>
        <Field label={t('bio')}><Input value={form.bio} onChange={set('bio')} /></Field>

        <button
          onClick={() => setTerms(!terms)}
          className={`w-full flex items-start gap-3 rounded-xl border px-3.5 py-3 text-start ${terms ? 'border-violet-400/50 bg-violet-500/10' : 'border-violet-500/15'}`}
        >
          <span className={`mt-0.5 w-5 h-5 rounded-md grid place-items-center shrink-0 ${terms ? 'naya-btn text-white' : 'border border-violet-400/30'}`}>
            {terms ? <Check size={12} /> : null}
          </span>
          <span className="text-xs text-violet-100/80 leading-relaxed">{t('hostTerms')}</span>
        </button>

        {err ? <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">{err}</p> : null}
        <Btn onClick={submit} loading={busy} className="w-full">{t('submitApplication')}</Btn>
        <p className="text-[11px] text-violet-300/40 leading-relaxed flex gap-2">
          <Info size={13} className="shrink-0 mt-0.5" /> {t('onlyOwnerPricing')}
        </p>
      </Card>
    </div>
  )
}

function WithdrawalSection({ wallet, settings, withdrawals, me, profile, onDone, toast, canConvert = true }) {
  const { t, lang } = useLang()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('instapay')
  const [account, setAccount] = useState('')
  const [busy, setBusy] = useState(false)
  const payoutRate = Math.max(0, Number(settings?.payoutRate) || 0)
  const currencySymbol = settings?.currencySymbol || 'ج.م'
  const amountCoins = Math.max(0, Math.floor(Number(amount) || 0))
  const estimatedCash = Math.round(amountCoins * payoutRate * 100) / 100
  const methodLabels = { instapay: lang === 'ar' ? 'إنستا باي' : 'InstaPay', vodafone: lang === 'ar' ? 'فودافون كاش' : 'Vodafone Cash', vodafone_cash: lang === 'ar' ? 'فودافون كاش' : 'Vodafone Cash', bank: lang === 'ar' ? 'حساب بنكي' : 'Bank account' }
  // the money request goes through one reviewed path (coins held once, refunded once
  // if rejected) — the same flow the coin store uses
  const keyRef = useRef(null)
  useEffect(() => { keyRef.current = null }, [amount, method, account])
  const minW = Number(settings?.minConvertCoins || 0)
  const maxW = Number(settings?.maxConvertCoins || 0)

  const submit = async () => {
    const amt = Math.floor(Number(amount) || 0)
    if (!amt || (minW > 0 && amt < minW)) return toast(t('belowConvertMin'))
    if (maxW > 0 && amt > maxW) return toast(t('aboveConvertMax'))
    if (amt > wallet.earnings) return toast(t('convertNotEnough'))
    if (!['instapay', 'vodafone', 'bank'].includes(method)) return toast(lang === 'ar' ? 'اختر طريقة سحب صحيحة' : 'Choose a valid withdrawal method')
    if (!account.trim()) return toast(lang === 'ar' ? 'أدخل بيانات وسيلة السحب أولاً' : 'Enter your payout details first')
    if (payoutRate <= 0) return toast(lang === 'ar' ? 'سعر تحويل الكوينز غير مضبوط حالياً' : 'Coin conversion rate is not configured')
    setBusy(true)
    try {
      if (!keyRef.current) {
        keyRef.current = (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
      }
      await requestConversion({ coins: amt, method, account, profile, idempotencyKey: keyRef.current })
      keyRef.current = null
      toast(t('convertSent'))
      setAmount('')
      onDone?.()
    } catch (e) {
      const map = {
        NOT_ELIGIBLE: t('convertNotHost'),
        RULE_DENIED: t('convertServerDenied'),
        BELOW_MIN: t('belowConvertMin'),
        ABOVE_MAX: t('aboveConvertMax'),
        NOT_ENOUGH_EARNINGS: t('convertNotEnough'),
        BAD_METHOD: lang === 'ar' ? 'طريقة السحب غير مدعومة' : 'Unsupported withdrawal method',
        ACCOUNT_REQUIRED: lang === 'ar' ? 'بيانات السحب مطلوبة' : 'Payout details are required',
      }
      toast(map[e?.code] || t('error'))
    } finally { setBusy(false) }
  }

  const statusBadge = (s) => {
    const map = {
      pending: { label: t('wPending'), tone: 'gold' },
      under_review: { label: t('wUnderReview'), tone: 'violet' },
      approved: { label: t('wApproved'), tone: 'green' },
      rejected: { label: t('wRejected'), tone: 'rose' },
      paid: { label: t('wPaid'), tone: 'green' },
    }
    const m = map[s] || map.pending
    return <Badge tone={m.tone}>{m.label}</Badge>
  }

  return (
    <>
      {canConvert ? (
        <Card>
          <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2"><Wallet size={15} className="text-amber-300" /> {lang === 'ar' ? 'تحويل الكوينز' : 'Convert Coins'}</h3>
          <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 mb-3 space-y-1">
            <p className="text-[11px] text-amber-100/70">{lang === 'ar' ? 'سعر التحويل الحالي' : 'Current conversion rate'}</p>
            <p className="text-sm font-bold text-amber-200" dir="ltr">1 {lang === 'ar' ? 'كوين' : 'coin'} = {payoutRate.toLocaleString('en-US', { maximumFractionDigits: 4 })} {currencySymbol}</p>
            <p className="text-[10px] text-violet-200/50">{lang === 'ar' ? 'القيمة النهائية تُثبت عند إرسال الطلب.' : 'The final value is locked when you submit the request.'}</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={lang === 'ar' ? 'عدد الكوينز المراد تحويلها' : 'Coins to convert'}>
              <Input type="number" min={minW || 1} max={Math.min(maxW || wallet.earnings, wallet.earnings)} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(minW)} />
            </Field>
            <div className="rounded-xl naya-soft px-3 py-2.5 flex flex-col justify-center">
              <p className="text-[10px] text-violet-200/55">{lang === 'ar' ? 'المبلغ المتوقع استلامه' : 'Estimated payout'}</p>
              <p className="text-xl font-extrabold text-emerald-200 mt-1">{estimatedCash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</p>
              <p className="text-[10px] text-violet-300/45">{lang === 'ar' ? 'رصيدك القابل للسحب' : 'Available earnings'}: {Number(wallet.earnings || 0).toLocaleString('en-US')} {t('coins')}</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <Field label={lang === 'ar' ? 'طريقة السحب' : 'Withdrawal method'}>
              <Select value={method} onChange={(e) => { setMethod(e.target.value); setAccount('') }}>
                <option value="instapay">{methodLabels.instapay}</option>
                <option value="vodafone">{methodLabels.vodafone}</option>
                <option value="bank">{methodLabels.bank}</option>
              </Select>
            </Field>
            <Field label={method === 'instapay' ? (lang === 'ar' ? 'عنوان الدفع أو رقم إنستا باي' : 'InstaPay address or number') : method === 'vodafone' ? (lang === 'ar' ? 'رقم فودافون كاش' : 'Vodafone Cash number') : (lang === 'ar' ? 'رقم الحساب أو IBAN واسم البنك' : 'Account number or IBAN and bank name')}>
              <Input value={account} onChange={(e) => setAccount(e.target.value)} dir="ltr" placeholder={method === 'instapay' ? 'name@instapay' : method === 'vodafone' ? '01xxxxxxxxx' : 'IBAN / Account details'} />
            </Field>
          </div>
          <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
            <p className="text-[11px] text-violet-300/50">{t('minWithdrawal')}: {minW} {t('coins')} · {lang === 'ar' ? 'الحد الأقصى' : 'Maximum'}: {maxW || '—'} {t('coins')}</p>
            <Btn onClick={submit} loading={busy} disabled={!amountCoins || !account.trim() || estimatedCash <= 0}><ArrowUpRight size={15} /> {lang === 'ar' ? 'إرسال طلب السحب' : 'Submit withdrawal'}</Btn>
          </div>
        </Card>
      ) : (
        <Card>
          <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2"><Wallet size={15} className="text-amber-300" /> {t('requestWithdrawal')}</h3>
          <p className="text-[11px] text-violet-300/50 leading-relaxed">{t('hostNotEligibleDesc')}</p>
        </Card>
      )}

      <section>
        <h3 className="font-display font-bold text-white mb-3">{t('withdrawalRequests')}</h3>
        {withdrawals.length === 0 ? (
          <Card><Empty icon={Wallet} title={t('noData')} /></Card>
        ) : (
          <div className="space-y-2">
            {withdrawals.map((w) => (
              <div key={w.id} className="naya-card p-3.5 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0"><ArrowUpRight size={15} className="text-amber-300" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{w.amount} {t('coins')} · {methodLabels[w.method] || w.method} · {Number(w.money || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</p>
                  <p className="text-[11px] text-violet-300/50">{fmtDate(w.createdAt, lang)}{w.adminNote ? ` · ${w.adminNote}` : ''}</p>
                  {w.paymentRef ? <p className="text-[10px] text-emerald-300/70" dir="ltr">{w.paymentRef}</p> : null}
                </div>
                {statusBadge(w.status)}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
