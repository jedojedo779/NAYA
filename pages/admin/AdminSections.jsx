import React, { useEffect, useMemo, useState } from 'react'
import {
  Search, Users, Crown, Phone, Wallet as WalletIcon, CreditCard, ArrowUpRight,
  Gift, Flag, ShieldCheck, Star, Check, X, MessageSquare, ExternalLink,
  ArrowLeft, Mail, CalendarDays, Activity, BadgeCheck, Coins, ShieldQuestion,
  Bell, LifeBuoy, Send,
} from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { useLiveShared } from '../../lib/useLive'
import { db } from '../../lib/db'
import { auth } from '../../lib/auth'
import { supabase } from '../../lib/supabase-client.js'
import { social } from '../../lib/social'
import {
  C, GROUP, getWallet, loadSettings, notify, logAudit, fmtDate, COUNTRIES,
} from '../../hooks/data'
import { useSuspendedIds, setUserSuspended, isSuspended } from '../../hooks/suspension'
import { reviewConversion, reviewHostApplication, isApprovedHost, setHostActive } from '../../hooks/redeem'
import { Avatar, Card, Btn, Badge, Coin, Input, Field, Select, Modal, Toast, Loading, Empty, Spinner } from '../../components/ui'

const cardCls = 'rounded-2xl bg-[#0f1220] border border-white/10 p-4'

// the picture a profile actually has: a library avatar (av:<id>) keeps its id,
// an uploaded photo is the stored URL
function avatarOf(p) {
  if (!p) return ''
  if (p.avatarUrl) return p.avatarUrl
  return p.avatarId ? `av:${p.avatarId}` : ''
}

export function UsersSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.profiles, { limit: 400 })
  const { data: callRows } = useLiveShared(C.hostProfiles, { limit: 200 })
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [adminIds, setAdminIds] = useState(() => new Set())
  const [openId, setOpenId] = useState(null)
  const [snapshot, setSnapshot] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const myId = auth.getCurrentUser()?.id
  const callSet = new Set((callRows || []).map((h) => h.id))
  const suspendedIds = useSuspendedIds()
  const isSusp = (p) => isSuspended(p, suspendedIds)

  // Admin accounts come from the real database permissions (the group's owner/admin
  // roles + the app's builder account) — never from a name or an e-mail address.
  useEffect(() => {
    let alive = true
    const loadAdmins = async () => {
      const ids = new Set()
      const me = auth.getCurrentUser()
      if (me && auth.isAppOwner()) ids.add(me.id)
      try {
        const members = await social.getGroupMembers(GROUP)
        ;(members || []).forEach((m) => {
          const role = String((m && m.role) || '').toLowerCase()
          if (role === 'owner' || role === 'admin') ids.add(m.id || m.userId)
        })
      } catch { /* keep what we already know */ }
      if (alive) setAdminIds(ids)
    }
    loadAdmins()
    return () => { alive = false }
  }, [])

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (rows || []).filter((p) => !needle || `${p.displayName} ${p.username}`.toLowerCase().includes(needle))
  }, [rows, q])

  const admins = list.filter((p) => adminIds.has(p.id))
  const customers = list.filter((p) => !adminIds.has(p.id))

  const toggleSuspend = async (p) => {
    if (!p) return
    // the owner's own account — and any admin account — can never be disabled here
    if (p.id === myId || adminIds.has(p.id)) {
      setConfirming(null)
      setToast(t('ownerCannotBeSuspended'))
      return
    }
    setBusy(p.id)
    const wasSuspended = isSusp(p)
    const next = !wasSuspended
    try {
      const ok = await setUserSuspended(p.id, next, myId)
      if (!ok) { setConfirming(null); setToast(t('suspendFailed')); return }
      try {
        await logAudit(next ? 'user.suspend' : 'user.activate', {
          userId: p.id,
          username: p.username || '',
          from: wasSuspended ? 'suspended' : 'active',
          to: next ? 'suspended' : 'active',
          at: new Date().toISOString(),
        }, profile)
      } catch { /* the audit trail must never mask a change that did land */ }
      setConfirming(null)
      setToast(next ? t('userSuspendedDone') : t('userActivatedDone'))
    } catch (e) {
      setConfirming(null)
      setToast(e?.code === 'RULE_DENIED' ? t('noPermissionForAction') : (e?.say || t('error')))
    } finally { setBusy('') }
  }

  const openUser = (p) => { setSnapshot(p); setOpenId(p.id) }
  const opened = (rows || []).find((r) => r.id === openId) || (snapshot && snapshot.id === openId ? snapshot : null)

  // the confirmation lives here so it is shown from BOTH views (the list and the
  // user's file) — it used to be rendered only with the list, so pressing the
  // button inside a user's file opened no dialog and nothing happened
  const confirmModal = (
    <Modal
      open={!!confirming}
      onClose={() => setConfirming(null)}
      title={confirming && isSusp(confirming) ? t('activateConfirmTitle') : t('suspendConfirmTitle')}
    >
      {confirming ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-white/[0.03] border border-white/10 p-3.5">
            <Avatar src={avatarOf(confirming)} name={confirming.displayName} size={42} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{confirming.displayName}</p>
              <p className="text-[11px] text-violet-300/60 truncate" dir="ltr">@{confirming.username}</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {isSusp(confirming) ? t('activateConfirmText') : t('suspendConfirmText')}
          </p>
          <div className="flex gap-2">
            <Btn variant="soft" className="flex-1" onClick={() => setConfirming(null)}>{t('cancel')}</Btn>
            <Btn
              variant={isSusp(confirming) ? 'primary' : 'danger'}
              className="flex-1"
              loading={busy === confirming.id}
              onClick={() => toggleSuspend(confirming)}
            >
              {isSusp(confirming) ? t('activate') : t('suspend')}
            </Btn>
          </div>
        </div>
      ) : null}
    </Modal>
  )

  if (openId && opened) {
    return (
      <div className="space-y-4">
        <UserFile
          p={opened}
          t={t}
          lang={lang}
          suspended={isSusp(opened)}
          isAdminAccount={adminIds.has(opened.id)}
          callApproved={callSet.has(opened.id)}
          isSelf={opened.id === myId || adminIds.has(opened.id)}
          busy={busy === opened.id}
          onToggle={() => setConfirming(opened)}
          onBack={() => { setOpenId(null); setSnapshot(null) }}
          toast={toast}
        />
        {confirmModal}
      </div>
    )
  }

  const renderRow = (p) => (
    <button
      key={p.id}
      type="button"
      onClick={() => openUser(p)}
      className={cardCls + ' w-full text-start flex items-center gap-3 flex-wrap hover:border-violet-400/30 transition-colors'}
    >
      <Avatar src={avatarOf(p)} name={p.displayName} size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white truncate flex items-center gap-2">
          {p.displayName}
          {callSet.has(p.id) ? <Crown size={13} className="text-amber-300" /> : null}
          {adminIds.has(p.id) ? <Badge tone="gold">{t('adminAccounts')}</Badge> : null}
          {isSusp(p) ? <Badge tone="rose">{t('statusSuspended')}</Badge> : null}
        </p>
        <p className="text-[11px] text-violet-300/50 truncate" dir="ltr">@{p.username} · {p.country || '—'}</p>
      </div>
      <span className="text-[11px] text-violet-300/40">{fmtDate(p.createdAt, lang)}</span>
      <span className="text-[11px] font-semibold text-violet-200/80 flex items-center gap-1">
        {t('openUserFile')} <ArrowLeft size={12} />
      </span>
    </button>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="font-display text-xl font-bold text-white">{t('manageUsers')}</h2>
        <div className="relative w-full sm:w-72">
          <Search size={15} className="absolute top-1/2 -translate-y-1/2 start-4 text-violet-300/50" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} className="ps-11" />
        </div>
      </div>
      {loading ? <Loading /> : list.length === 0 ? <Card><Empty icon={Users} title={t('noData')} /></Card> : (
        <>
          <div className="space-y-2">
            <p className="text-[11px] font-bold tracking-wide text-violet-300/60">{t('customerAccounts')}</p>
            {customers.length === 0 ? (
              <Card><Empty icon={Users} title={t('noData')} /></Card>
            ) : (
              <div className="grid gap-2">{customers.map(renderRow)}</div>
            )}
          </div>
          {admins.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-bold tracking-wide text-amber-300/70">{t('adminAccounts')}</p>
              <div className="grid gap-2">{admins.map(renderRow)}</div>
            </div>
          ) : null}
        </>
      )}
      {confirmModal}
      <Toast message={toast} />
    </div>
  )
}

function StatBox({ icon: Icon, label, value, tone = 'text-violet-300' }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
      <Icon size={14} className={tone} />
      <p className="text-[10.5px] text-slate-400 mt-2">{label}</p>
      <p className="text-sm font-bold text-white mt-0.5">{value}</p>
    </div>
  )
}

function UserFile({ p, t, lang, suspended, isAdminAccount, callApproved, isSelf, busy, onToggle, onBack, toast }) {
  const [stats, setStats] = useState(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      const out = { balance: 0, earned: 0, outgoing: 0, incoming: 0, spent: 0 }
      try { const w = await getWallet(p.id); out.balance = w.balance; out.earned = w.earnings } catch { /* wallet optional */ }
      try { out.outgoing = await db.countShared(C.calls, { callerId: p.id }) } catch { /* optional */ }
      try { out.incoming = await db.countShared(C.calls, { calleeId: p.id }) } catch { /* optional */ }
      try { out.spent = Number(await db.sumShared(C.calls, 'coinsSpent', { callerId: p.id })) || 0 } catch { /* optional */ }
      if (alive) setStats(out)
    }
    setStats(null)
    load()
    return () => { alive = false }
  }, [p.id])

  const rowsInfo = [
    { icon: Mail, label: t('emailLabel'), value: p.email || '—', ltr: true },
    { icon: Flag, label: t('country'), value: p.country || '—' },
    { icon: CalendarDays, label: t('joinedAt'), value: fmtDate(p.createdAt, lang) },
    { icon: ShieldCheck, label: t('accountStatus'), value: suspended ? t('statusSuspended') : t('statusActive'), tone: suspended ? 'text-rose-300' : 'text-emerald-300' },
  ]

  const checks = [
    { ok: Number(p.age) >= 18, label: t('verifiedAdult') },
    { ok: !!(p.displayName && p.username), label: t('profileCompleteLabel') },
    { ok: callApproved, label: t('callsAvailable') },
    { ok: isAdminAccount, label: t('adminAccounts') },
  ]

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 min-h-[38px] hover:bg-white/10"
      >
        <ArrowLeft size={14} /> {t('back')}
      </button>

      <div className={cardCls + ' flex items-center gap-4 flex-wrap'}>
        <Avatar src={avatarOf(p)} name={p.displayName} size={64} ring />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-bold text-white truncate">{p.displayName}</p>
          <p className="text-xs text-violet-300/60 truncate" dir="ltr">@{p.username || '—'}</p>
          <div className="flex items-center gap-1.5 flex-wrap mt-2">
            {suspended
              ? <Badge tone="rose">{t('statusSuspended')}</Badge>
              : <Badge tone="green">{t('statusActive')}</Badge>}
            {isAdminAccount ? <Badge tone="gold">{t('adminAccounts')}</Badge> : null}
            {callApproved ? <Badge tone="violet">{t('callsAvailable')}</Badge> : null}
          </div>
        </div>
        {isSelf ? (
          <p className="text-[11px] text-amber-200/70 max-w-[220px]">{t('ownerCannotBeSuspended')}</p>
        ) : (
          <Btn
            variant={suspended ? 'soft' : 'danger'}
            className="!min-h-[38px] !px-4 !text-xs"
            loading={busy}
            onClick={onToggle}
          >
            {suspended ? t('activate') : t('suspend')}
          </Btn>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        {rowsInfo.map((r) => (
          <div key={r.label} className={cardCls + ' flex items-center gap-3' }>
            <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0">
              <r.icon size={15} className="text-violet-300" />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] text-slate-400">{r.label}</p>
              <p className={`text-sm font-semibold truncate ${r.tone || 'text-white'}`} dir={r.ltr ? 'ltr' : undefined}>{r.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-bold tracking-wide text-violet-300/60">{t('activityStats')}</p>
        {stats === null ? <Loading /> : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <StatBox icon={Phone} label={t('callsAsCaller')} value={stats.outgoing} tone="text-sky-300" />
            <StatBox icon={Phone} label={t('callsAsCallee')} value={stats.incoming} tone="text-violet-300" />
            <StatBox icon={Coins} label={t('coinsSpentTotal')} value={stats.spent} tone="text-fuchsia-300" />
            <StatBox icon={WalletIcon} label={t('currentBalance')} value={stats.balance} tone="text-emerald-300" />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-bold tracking-wide text-violet-300/60">{t('verification')}</p>
        <div className={cardCls + ' grid gap-2'}>
          {checks.map((c) => (
            <div key={c.label} className="flex items-center gap-2 text-[12.5px]">
              {c.ok
                ? <BadgeCheck size={15} className="text-emerald-300" />
                : <ShieldQuestion size={15} className="text-slate-500" />}
              <span className={c.ok ? 'text-slate-200' : 'text-slate-500'}>{c.label}</span>
            </div>
          ))}
        </div>
      </div>

      {!stats ? null : (
        <p className="text-[11px] text-violet-300/40 flex items-center gap-1.5">
          <Activity size={12} /> {t('earningsTotal')}: {stats.earned}
        </p>
      )}

      <Toast message={toast} />
    </div>
  )
}

export function HostsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: apps, loading } = useLiveShared(C.hostApps, { limit: 200, order: '-createdAt' })
  const { data: hostRowsRaw } = useLiveShared(C.hostProfiles, { limit: 200 })
  const { data: hostStatusRows } = useLiveShared(C.hostStatus, { limit: 200 })
  const hosts = useMemo(() => {
    const avail = new Map((hostStatusRows || []).map((s) => [s.hostId, !!s.available]))
    return (hostRowsRaw || []).map((h) => ({
      ...h,
      available: avail.has(h.id) ? avail.get(h.id) : !!h.available,
    }))
  }, [hostRowsRaw, hostStatusRows])
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  // the note sheet serves two decisions, and each must say which one it is
  const [noteFor, setNoteFor] = useState(null)
  const [noteMode, setNoteMode] = useState('reject')
  const [note, setNote] = useState('')
  const [priceFor, setPriceFor] = useState(null)
  const [prices, setPrices] = useState({ priceVideo: '' })
  // pausing a host is its own action, with its own reason
  const [stopFor, setStopFor] = useState(null)
  const [stopReason, setStopReason] = useState('')
  const [statusFilter, setStatusFilter] = useState('pending')
  const { data: auditRows } = useLiveShared(C.audit, { limit: 300, order: '-createdAt' })
  const { data: profileRows } = useLiveShared(C.profiles, { limit: 400 })

  const nameById = useMemo(
    () => new Map((profileRows || []).map((p) => [p.id, p.displayName || p.username || String(p.id || '').slice(0, 8)])),
    [profileRows],
  )

  const statusCounts = useMemo(() => {
    const out = { pending: 0, info: 0, approved: 0, rejected: 0 }
    ;(apps || []).forEach((a) => { if (out[a.status] != null) out[a.status] += 1 })
    return out
  }, [apps])

  const statusFilters = [
    ['pending', t('statusPending'), statusCounts.pending],
    ['info', t('statusMoreInfo'), statusCounts.info],
    ['approved', t('statusApproved'), statusCounts.approved],
    ['rejected', t('statusRejected'), statusCounts.rejected],
    ['all', t('filterAllStatuses'), (apps || []).length],
  ]

  const pending = (apps || []).filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
  // every host.* change the dashboard made — who did it and when
  const hostLog = useMemo(
    () => (auditRows || []).filter((r) => String(r.action || '').startsWith('host.')).slice(0, 40),
    [auditRows],
  )

  const decideApplication = async (a, decision, decisionNote = '') => {
    setBusy(a.userId)
    try {
      await reviewHostApplication(a, decision, decisionNote)
      setNoteFor(null); setNote('')
      setToast(decision === 'approved' ? t('approved') : decision === 'rejected' ? t('rejected') : t('saved'))
    } catch { setToast(t('error')) } finally { setBusy('') }
  }

  const approve = async (a) => decideApplication(a, 'approved')

  const reject = async (a) => {
    if (!String(note || '').trim()) { setToast(t('reasonRequired')); return }
    await decideApplication(a, 'rejected', note)
  }

  const askInfo = async (a) => {
    if (!String(note || '').trim()) { setToast(t('reasonRequired')); return }
    await decideApplication(a, 'info', note)
  }

  // Pause / reactivate is a server-side host state change. It disables call reception
  // and conversion eligibility without suspending the entire user account.
  const pauseHost = async (h) => {
    if (!String(stopReason || '').trim()) { setToast(t('reasonRequired')); return }
    setBusy(h.id)
    try {
      const ok = await setHostActive({ userId: h.id, active: false, actor: profile, reason: stopReason })
      setToast(ok ? t('hostSuspendedOk') : t('hostActionFailed'))
      setStopFor(null); setStopReason('')
    } catch { setToast(t('hostActionFailed')) } finally { setBusy('') }
  }

  const restartHost = async (h) => {
    setBusy(h.id)
    try {
      const ok = await setHostActive({ userId: h.id, active: true, actor: profile })
      setToast(ok ? t('hostReactivatedOk') : t('hostActionFailed'))
    } catch { setToast(t('hostActionFailed')) } finally { setBusy('') }
  }

  const savePrices = async () => {
    try {
      const { error } = await supabase.rpc('naya_admin_set_host_pricing', {
        p_user_id: priceFor.id, p_audio: Number(priceFor.priceAudio || 0), p_video: Number(prices.priceVideo),
      })
      if (error) throw error
      setPriceFor(null)
      setToast(t('saved'))
    } catch { setToast(t('error')) }
  }

  return (
    <div className="space-y-5">
      <h2 className="font-display text-xl font-bold text-white">{t('manageHosts')}</h2>

      <section>
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
          <h3 className="text-sm font-semibold text-violet-200/70">{t('reviewApplications')}</h3>
          <div className="flex gap-1 flex-wrap">
            {statusFilters.map(([key, label, count]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold min-h-[32px] ${statusFilter === key ? 'bg-violet-500/25 text-white' : 'bg-white/5 text-violet-200/60'}`}
              >
                {label} ({count})
              </button>
            ))}
          </div>
        </div>
        {loading ? <Loading /> : pending.length === 0 ? <div className={cardCls}><p className="text-sm text-violet-200/40">{t('noData')}</p></div> : (
          <div className="grid gap-2">
            {pending.map((a) => (
              <div key={a.id} className={cardCls}>
                <div className="flex items-start gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                      {a.fullName || nameById.get(a.userId)}
                      <Badge tone={a.status === 'approved' ? 'green' : a.status === 'rejected' ? 'rose' : a.status === 'info' ? 'violet' : 'gold'}>
                        {a.status === 'approved' ? t('statusApproved') : a.status === 'rejected' ? t('statusRejected') : a.status === 'info' ? t('statusMoreInfo') : t('statusPending')}
                      </Badge>
                    </p>
                    <p className="text-[11px] text-violet-300/50 mt-0.5">
                      {a.country} · {a.age} · ID: <span dir="ltr">{a.idNumber}</span>
                    </p>
                    <p className="text-[11px] text-violet-300/40 mt-0.5">
                      {t('submittedAt')}: {fmtDate(a.createdAt, lang)}
                      {a.decidedBy ? ` · ${t('by')} ${a.decidedBy === profile?.id ? (profile?.displayName || '—') : (nameById.get(a.decidedBy) || '—')}` : ''}
                    </p>
                    {a.adminNote ? <p className="text-[11px] text-amber-200/70 mt-1">{a.adminNote}</p> : null}
                    <p className="text-[11px] text-violet-300/40 mt-0.5">
                      {a.payoutMethod} · <span dir="ltr">{a.payoutAccount || '—'}</span>
                    </p>
                    {a.bio ? <p className="text-[11px] text-violet-200/50 mt-1.5">{a.bio}</p> : null}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {a.status === 'approved' ? (
                      <Badge tone="green"><BadgeCheck size={12} /> {t('hostApproved')}</Badge>
                    ) : (
                      <>
                        <Btn className="!min-h-[36px] !px-3 !text-xs" loading={busy === a.userId} onClick={() => approve(a)}>
                          <Check size={14} /> {t('approve')}
                        </Btn>
                        <Btn variant="soft" className="!min-h-[36px] !px-3 !text-xs" onClick={() => { setNoteFor(a); setNoteMode('info'); setNote(a.adminNote || '') }}>
                          <MessageSquare size={14} /> {t('askInfo')}
                        </Btn>
                        <Btn variant="danger" className="!min-h-[36px] !px-3 !text-xs" onClick={() => { setNoteFor(a); setNoteMode('reject'); setNote('') }}>
                          <X size={14} /> {t('reject')}
                        </Btn>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-sm font-semibold text-violet-200/70 mb-2">{t('approvedHostsList')} ({(hosts || []).length})</h3>
        {(hosts || []).length === 0 ? (
          <div className={cardCls}><p className="text-sm text-violet-200/40">{t('noData')}</p></div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-2">
            {(hosts || []).map((h) => {
              const stopped = !!h.suspended
              return (
                <div key={h.id} className={cardCls + ' space-y-2.5'}>
                  <div className="flex items-center gap-3">
                    <Avatar src={h.avatarUrl} name={h.displayName} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{h.displayName || String(h.id).slice(0, 8)}</p>
                      <p className="text-[11px] text-violet-300/50">
                        {h.priceVideo} C · <Star size={10} className="inline text-amber-300" /> {h.rating || '—'}
                      </p>
                    </div>
                    <Badge tone={stopped ? 'rose' : 'green'}>
                      {stopped ? t('hostStoppedBadge') : t('statusApproved')}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Btn
                      variant="soft"
                      className="!min-h-[32px] !px-2.5 !text-[11px]"
                      onClick={() => { setPriceFor(h); setPrices({ priceVideo: h.priceVideo || 0 }) }}
                    >
                      {t('hostPricing')}
                    </Btn>
                    {stopped ? (
                      <Btn
                        className="!min-h-[32px] !px-2.5 !text-[11px]"
                        loading={busy === h.id}
                        onClick={() => restartHost(h)}
                      >
                        <Check size={13} /> {t('reactivateHost')}
                      </Btn>
                    ) : (
                      <Btn
                        variant="danger"
                        className="!min-h-[32px] !px-2.5 !text-[11px]"
                        onClick={() => { setStopFor(h); setStopReason('') }}
                      >
                        <X size={13} /> {t('suspendHost')}
                      </Btn>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-sm font-semibold text-violet-200/70 mb-2">{t('hostChangeLog')}</h3>
        {hostLog.length === 0 ? (
          <div className={cardCls}><p className="text-sm text-violet-200/40">{t('noHostChanges')}</p></div>
        ) : (
          <div className="grid gap-1.5">
            {hostLog.map((r) => {
              let d = {}
              try { d = JSON.parse(r.details || '{}') || {} } catch { d = {} }
              const who = d.userId ? (nameById.get(d.userId) || String(d.userId).slice(0, 8)) : '—'
              const label = ({
                'host.approve': t('statusApproved'),
                'host.reject': t('statusRejected'),
                'host.askInfo': t('statusMoreInfo'),
                'host.suspend': t('suspendHost'),
                'host.reactivate': t('reactivateHost'),
                'host.pricing': t('hostPricing'),
                'host.availability': t('availableForCalls'),
                'host.apply': t('applyHost'),
              })[r.action] || String(r.action || '').replace('host.', '')
              return (
                <div key={r.id} className="rounded-xl bg-[#0f1220] border border-white/10 px-3 py-2 flex items-center gap-2 flex-wrap text-[11px]">
                  <span className="font-bold text-white">{label}</span>
                  <span className="text-violet-200/60">{who}</span>
                  {d.reason ? <span className="text-amber-200/70">· {d.reason}</span> : null}
                  <span className="ms-auto text-violet-300/40">
                    {r.actorEmail || '—'} · {fmtDate(r.createdAt, lang)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <Modal open={!!noteFor} onClose={() => setNoteFor(null)} title={noteMode === 'reject' ? t('reject') : t('askInfo')}>
        <Field label={t('reason')}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex gap-2 mt-4">
          <Btn variant="soft" className="flex-1" onClick={() => setNoteFor(null)}>{t('cancel')}</Btn>
          {noteMode === 'reject' ? (
            <Btn variant="danger" className="flex-1" loading={busy === noteFor?.id} onClick={() => reject(noteFor)}>{t('reject')}</Btn>
          ) : (
            <Btn className="flex-1" loading={busy === noteFor?.id} onClick={() => askInfo(noteFor)}>{t('askInfo')}</Btn>
          )}
        </div>
      </Modal>

      <Modal open={!!stopFor} onClose={() => setStopFor(null)} title={t('suspendHost')}>
        <p className="text-[11px] text-violet-200/60 mb-3 leading-relaxed">
          {stopFor?.displayName || String(stopFor?.id || '').slice(0, 8)}
        </p>
        <Field label={t('suspendReason')}>
          <Input value={stopReason} onChange={(e) => setStopReason(e.target.value)} />
        </Field>
        <div className="flex gap-2 mt-4">
          <Btn variant="soft" className="flex-1" onClick={() => setStopFor(null)}>{t('cancel')}</Btn>
          <Btn variant="danger" className="flex-1" loading={busy === stopFor?.id} onClick={() => pauseHost(stopFor)}>
            {t('suspendHost')}
          </Btn>
        </div>
      </Modal>

      <Modal open={!!priceFor} onClose={() => setPriceFor(null)} title={t('hostPricing')}>
        <div className="grid grid-cols-1 gap-3">
          <Field label={t('priceVideo')}>
            <Input type="number" value={prices.priceVideo} onChange={(e) => setPrices((p) => ({ ...p, priceVideo: e.target.value }))} />
          </Field>
        </div>
        <Btn className="w-full mt-4" onClick={savePrices}>{t('save')}</Btn>
      </Modal>
      <Toast message={toast} />
    </div>
  )
}

export function CallsSection() {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.calls, { limit: 300, order: '-createdAt' })
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('manageCalls')}</h2>
      {loading ? <Loading /> : (rows || []).length === 0 ? <Card><Empty icon={Phone} title={t('noCalls')} /></Card> : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-white/5 text-[11px] uppercase text-violet-200/50">
              <tr>
                <th className="text-start px-3 py-2.5">{t('from')}</th>
                <th className="text-start px-3 py-2.5">{t('to')}</th>
                <th className="text-start px-3 py-2.5">{t('type')}</th>
                <th className="text-start px-3 py-2.5">{t('duration')}</th>
                <th className="text-start px-3 py-2.5">{t('callCost')}</th>
                <th className="text-start px-3 py-2.5">{t('hostEarnings')}</th>
                <th className="text-start px-3 py-2.5">{t('platformCommission')}</th>
                <th className="text-start px-3 py-2.5">{t('date')}</th>
              </tr>
            </thead>
            <tbody>
              {(rows || []).map((c) => (
                <tr key={c.id} className="border-t border-white/5 text-violet-100/80">
                  <td className="px-3 py-2.5 truncate max-w-[140px]">{c.callerName}</td>
                  <td className="px-3 py-2.5 truncate max-w-[140px]">{c.calleeName}</td>
                  <td className="px-3 py-2.5">{c.type === 'video' ? t('videoCall') : t('legacyCall')}</td>
                  <td className="px-3 py-2.5">{c.billedMinutes || 0} {t('minuteShort')}</td>
                  <td className="px-3 py-2.5 text-amber-200">{c.coinsSpent || 0}</td>
                  <td className="px-3 py-2.5 text-emerald-300">{c.hostEarnings || 0}</td>
                  <td className="px-3 py-2.5 text-violet-300">{c.platformFee || 0}</td>
                  <td className="px-3 py-2.5 text-[11px] text-violet-300/50">{fmtDate(c.createdAt, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function WalletSection() {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.ledger, { limit: 300, order: '-createdAt' })
  const { data: walletRows } = useLiveShared(C.wallets, { limit: 300 })
  const { data: profileRows } = useLiveShared(C.profiles, { limit: 300 })
  const [totals, setTotals] = useState({ balance: 0, earnings: 0 })

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const [b, e] = await Promise.all([
          db.sumShared(C.wallets, 'balance'),
          db.sumShared(C.wallets, 'earnings'),
        ])
        if (alive) setTotals({ balance: Number(b || 0), earnings: Number(e || 0) })
      } catch { /* totals are a summary, never block the ledger */ }
    }
    load()
    return () => { alive = false }
  }, [walletRows?.length])

  const nameOf = (id) => {
    const p = (profileRows || []).find((x) => x.id === id)
    return p?.displayName || String(id || '').slice(0, 8)
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('manageWallet')}</h2>

      <div className="grid grid-cols-2 gap-2">
        <div className={cardCls}>
          <p className="text-[11px] text-slate-400">{t('totalCoinsHeld')}</p>
          <p className="font-display text-2xl font-extrabold text-amber-200 mt-1">{totals.balance.toLocaleString('en-US')}</p>
        </div>
        <div className={cardCls}>
          <p className="text-[11px] text-slate-400">{t('totalEarningsHeld')}</p>
          <p className="font-display text-2xl font-extrabold text-emerald-300 mt-1">{totals.earnings.toLocaleString('en-US')}</p>
        </div>
      </div>

      <section>
        <h3 className="text-sm font-semibold text-violet-200/70 mb-2">{t('coinBalances')}</h3>
        {(walletRows || []).length === 0 ? (
          <Card><Empty icon={WalletIcon} title={t('noData')} /></Card>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-sm min-w-[420px]">
              <thead className="bg-white/5 text-[11px] uppercase text-violet-200/50">
                <tr>
                  <th className="text-start px-3 py-2.5">{t('account')}</th>
                  <th className="text-start px-3 py-2.5">{t('balance')}</th>
                  <th className="text-start px-3 py-2.5">{t('earningsBalance')}</th>
                </tr>
              </thead>
              <tbody>
                {(walletRows || []).map((w) => (
                  <tr key={w.id} className="border-t border-white/5 text-violet-100/80">
                    <td className="px-3 py-2.5 truncate max-w-[220px]">{nameOf(w.id)}</td>
                    <td className="px-3 py-2.5 text-amber-200">{Number(w.balance || 0).toLocaleString('en-US')}</td>
                    <td className="px-3 py-2.5 text-emerald-300">{Number(w.earnings || 0).toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <h3 className="text-sm font-semibold text-violet-200/70">{t('purchaseHistory')}</h3>
      {loading ? <Loading /> : (rows || []).length === 0 ? <Card><Empty icon={WalletIcon} title={t('noTransactions')} /></Card> : (
        <div className="grid gap-1.5">
          {(rows || []).map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-xl bg-[#0f1220] border border-white/5 px-3 py-2.5">
              <span className={`text-sm font-bold w-16 shrink-0 ${Number(r.amount) > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {Number(r.amount) > 0 ? '+' : ''}{r.amount}
              </span>
              <span className="text-xs text-violet-100/80 shrink-0 w-28 truncate">{r.kind}</span>
              <span className="text-[11px] text-violet-300/50 flex-1 truncate">{r.note || '—'}</span>
              <span className="text-[10px] text-violet-300/40 shrink-0">{fmtDate(r.createdAt, lang)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function PaymentsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.payments, { limit: 300, order: '-createdAt' })
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [receiptBusy, setReceiptBusy] = useState('')

  const showReceipt = async (p) => {
    if (!p.receiptPath) { setToast('لا توجد صورة إيصال مرفقة بهذا الطلب'); return }
    setReceiptBusy(p.id)
    try {
      const { data, error } = await supabase.storage.from('naya-topup-receipts').createSignedUrl(p.receiptPath, 300)
      if (error) throw error
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (e) { setToast(e?.message || t('error')) } finally { setReceiptBusy('') }
  }

  const confirm = async (p) => {
    setBusy(p.id)
    try {
      const { data, error } = await supabase.rpc('naya_admin_review_topup', {
        p_payment_id: String(p.id), p_decision: 'confirmed',
      })
      if (error) {
        if (String(error.message || '').includes('FINANCE_PAUSED')) { setToast(t('financePaused', 'اعتماد الشحن متوقف مؤقتًا من قسم الأمان')); return }
        throw error
      }
      if (!data) { setToast(t('alreadyProcessed')); return }
      setToast(t('balanceUpdated'))
    } catch (e) {
      const raw = String(e?.message || '')
      setToast(raw.includes('ALREADY_PROCESSED') ? t('alreadyProcessed') : raw.includes('ADMIN_PERMISSION_DENIED') || raw.includes('ADMIN_REQUIRED') ? t('error') : t('error'))
    } finally { setBusy('') }
  }

  const fail = async (p) => {
    setBusy(p.id)
    try {
      const { data, error } = await supabase.rpc('naya_admin_review_topup', {
        p_payment_id: String(p.id), p_decision: 'failed',
      })
      if (error) throw error
      if (!data) { setToast(t('alreadyProcessed')); return }
      setToast(t('saved'))
    } catch (e) {
      setToast(e?.code === 'EXPECT_FAILED' || e?.code === 'CONFLICT' ? t('alreadyProcessed') : t('error'))
    } finally { setBusy('') }
  }

  const tone = (s) => (s === 'confirmed' ? 'green' : s === 'failed' ? 'rose' : 'gold')
  const label = (s) => (s === 'confirmed' ? t('pConfirmed') : s === 'failed' ? t('pFailed') : t('pPending'))

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('managePayments')}</h2>
      <p className="text-[11px] text-violet-300/50">{t('paymentNote')}</p>
      {loading ? <Loading /> : (rows || []).length === 0 ? <Card><Empty icon={CreditCard} title={t('noData')} /></Card> : (
        <div className="grid gap-2">
          {(rows || []).map((p) => (
            <div key={p.id} className={cardCls + ' flex items-center gap-3 flex-wrap'}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{p.userName || p.userId?.slice(0, 8)}</p>
                <p className="text-[11px] text-violet-300/50">
                  {p.coins} {t('coins')} · ${Number(p.price).toFixed(2)} · {p.method}
                  {p.reference ? ` · ${t('paymentReference')}: ${p.reference}` : ''}
                </p>
                <p className="mt-1 text-[11px] text-violet-200/70">اسم المحوّل: {p.senderName || 'غير مسجل'}</p>
                {p.receiptPath ? <button onClick={() => showReceipt(p)} disabled={receiptBusy===p.id} className="mt-2 rounded-lg bg-violet-500/15 px-3 py-1.5 text-[11px] font-semibold text-violet-200 disabled:opacity-50">{receiptBusy===p.id?'جارٍ فتح الإيصال…':'عرض صورة إثبات التحويل'}</button> : <p className="mt-1 text-[10px] text-rose-300/70">لا يوجد إيصال مرفق</p>}
              </div>
              <span className="text-[10px] text-violet-300/40">{fmtDate(p.createdAt, lang)}</span>
              <Badge tone={tone(p.status)}>{label(p.status)}</Badge>
              {p.status === 'pending' ? (
                <div className="flex gap-2">
                  <Btn className="!min-h-[34px] !px-3 !text-xs" loading={busy === p.id} onClick={() => confirm(p)}>
                    <Check size={13} /> {t('confirmPayment')}
                  </Btn>
                  <Btn variant="danger" className="!min-h-[34px] !px-3 !text-xs" onClick={() => fail(p)}>{t('reject')}</Btn>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}

export function WithdrawalsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.withdrawals, { limit: 300, order: '-createdAt' })
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [rejectFor, setRejectFor] = useState(null)
  const [reason, setReason] = useState('')
  const [payFor, setPayFor] = useState(null)
  const [payRef, setPayRef] = useState('')

  // one winner per step: each write only lands while the row still holds what we
  // read, a rejection refunds the held coins exactly once (in the same call), and
  // "paid" is its own step — approval never marks money as paid
  const act = async (w, status, extra) => {
    setBusy(w.id)
    try {
      await reviewConversion(w, status, profile, extra)
      setRejectFor(null); setReason(''); setPayFor(null); setPayRef('')
      setToast(t('saved'))
    } catch (e) {
      const map = {
        ALREADY_PROCESSED: t('alreadyProcessed'),
        NOT_APPROVED: t('paidNeedsApproval'),
        HOST_NOT_ELIGIBLE: t('hostMustApproveFirst'),
        FINANCE_PAUSED: t('financePaused', 'اعتماد التحويلات متوقف مؤقتًا من قسم الأمان'),
      }
      setToast(map[e?.code] || t('error'))
    } finally { setBusy('') }
  }

  // the approving admin re-checks eligibility at the moment of approval; the server
  // holds the same rule, so a forged screen cannot approve an ineligible account
  const approve = async (w) => {
    setBusy(w.id)
    try {
      const guard = await loadSettings().catch(() => ({}))
      if (guard.finWithdrawApprove === false) { setToast(t('financePaused', 'اعتماد التحويلات متوقف مؤقتًا من قسم الأمان')); return }
      const ok = await isApprovedHost(w.hostId)
      if (!ok) { setToast(t('hostMustApproveFirst')); return }
    } catch { /* let the server decide */ } finally { setBusy('') }
    await act(w, 'approved')
  }

  const tone = (s) => (s === 'paid' ? 'green' : s === 'approved' ? 'violet' : s === 'rejected' ? 'rose' : s === 'under_review' ? 'violet' : 'gold')
  const label = (s) => ({ pending: t('wPending'), under_review: t('wUnderReview'), approved: t('wApproved'), rejected: t('wRejected'), paid: t('wPaid') }[s] || s)
  const open = (s) => s !== 'paid' && s !== 'rejected'

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('manageWithdrawals')}</h2>
      {loading ? <Loading /> : (rows || []).length === 0 ? <Card><Empty icon={ArrowUpRight} title={t('noData')} /></Card> : (
        <div className="grid gap-2">
          {(rows || []).map((w) => (
            <div key={w.id} className={cardCls + ' flex items-center gap-3 flex-wrap'}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{w.hostName || String(w.hostId || '').slice(0, 8)}</p>
                <p className="text-[11px] text-violet-300/50">
                  {w.amount} {t('coins')} · {w.method} · <span dir="ltr">{w.account || '—'}</span>
                </p>
                <p className="text-[11px] text-emerald-300/70">
                  {t('moneyValue')}: ${Number(w.money ?? Number(w.amount) * Number(w.rate || 0)).toFixed(2)}
                  {w.refunded ? ` · ${t('txConvertRefund')}` : ''}
                </p>
                {w.refunded && w.rejectReason ? (
                  <p className="text-[11px] text-rose-300/70 mt-0.5">{t('rejectReasonLabel')}: {w.rejectReason}</p>
                ) : null}
                {w.status === 'paid' && w.paymentRef ? (
                  <p className="text-[11px] text-violet-200/60 mt-0.5">{t('paymentRef')}: <span dir="ltr">{w.paymentRef}</span></p>
                ) : null}
              </div>
              <span className="text-[10px] text-violet-300/40">{fmtDate(w.createdAt, lang)}</span>
              <Badge tone={tone(w.status)}>{label(w.status)}</Badge>
              <div className="flex gap-1.5 flex-wrap">
                {w.status === 'pending' ? (
                  <Btn variant="soft" className="!min-h-[32px] !px-2.5 !text-[11px]" onClick={() => act(w, 'under_review')}>{t('underReview')}</Btn>
                ) : null}
                {open(w.status) && w.status !== 'approved' ? (
                  <Btn className="!min-h-[32px] !px-2.5 !text-[11px]" loading={busy === w.id} onClick={() => approve(w)}>{t('approve')}</Btn>
                ) : null}
                {w.status === 'approved' ? (
                  <Btn variant="gold" className="!min-h-[32px] !px-2.5 !text-[11px]" onClick={() => { setPayFor(w); setPayRef('') }}>{t('markPaid')}</Btn>
                ) : null}
                {open(w.status) ? (
                  <Btn variant="danger" className="!min-h-[32px] !px-2.5 !text-[11px]" onClick={() => { setRejectFor(w); setReason('') }}>{t('reject')}</Btn>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!rejectFor} onClose={() => setRejectFor(null)} title={t('rejectConfirmTitle')}>
        {rejectFor ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-300">
              {rejectFor.hostName || String(rejectFor.hostId).slice(0, 8)} · {rejectFor.amount} {t('coins')} · ${Number(rejectFor.money || 0).toFixed(2)}
            </p>
            <p className="text-[11px] text-emerald-300/70">{t('rejectRefundNote')}</p>
            <Field label={t('rejectReasonLabel')}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Btn variant="soft" className="flex-1" onClick={() => setRejectFor(null)}>{t('cancel')}</Btn>
              <Btn variant="danger" className="flex-1" loading={busy === rejectFor.id} onClick={() => act(rejectFor, 'rejected', { reason })}>
                {t('reject')}
              </Btn>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={!!payFor} onClose={() => setPayFor(null)} title={t('markPaidTitle')}>
        {payFor ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-300">
              {payFor.hostName || String(payFor.hostId).slice(0, 8)} · ${Number(payFor.money || 0).toFixed(2)} · {payFor.method} · <span dir="ltr">{payFor.account || '—'}</span>
            </p>
            <p className="text-[11px] text-amber-200/70">{t('paidNote')}</p>
            <Field label={t('paymentRef')}>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} dir="ltr" placeholder="TRX-…" />
            </Field>
            <div className="flex gap-2">
              <Btn variant="soft" className="flex-1" onClick={() => setPayFor(null)}>{t('cancel')}</Btn>
              <Btn variant="gold" className="flex-1" loading={busy === payFor.id} onClick={() => act(payFor, 'paid', { paymentRef: payRef })}>
                {t('markPaid')}
              </Btn>
            </div>
          </div>
        ) : null}
      </Modal>

      <p className="text-[11px] text-violet-300/40">{t('paymentNote')}</p>
      <p className="text-[11px] text-violet-300/40">{t('paidNote')} · {t('rejectRefundNote')}</p>
      <Toast message={toast} />
    </div>
  )
}

export function GiftsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.gifts, { limit: 100 })
  const [form, setForm] = useState({ icon: '🎁', image: '', nameAr: '', nameEn: '', price: 10 })
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const add = async () => {
    if (!form.nameAr && !form.nameEn) return
    setBusy(true)
    try {
      const giftId = `gift-${Date.now().toString(36)}`
      await db.insertShared(C.gifts, {
        id: giftId,
        icon: form.icon, image: form.image || '', nameAr: form.nameAr, nameEn: form.nameEn,
        price: Math.max(0, Math.round(Number(form.price) || 0)), hidden: false,
        order: (rows || []).length + 1,
      }, giftId, { visibleTo: 'public', groupId: GROUP })
      await logAudit('gift.create', form, profile)
      setForm({ icon: '🎁', image: '', nameAr: '', nameEn: '', price: 10 })
      setToast(t('saved'))
    } catch (e) { setToast(`${t('error')}: ${e?.message || e?.details || 'تعذر حفظ الهدية'}`) } finally { setBusy(false) }
  }

  const toggle = async (g) => {
    try { await db.updateShared(C.gifts, g.id, { hidden: !g.hidden }); setToast(t('saved')) } catch (e) { setToast(`${t('error')}: ${e?.message || e?.details || 'تعذر تغيير حالة الهدية'}`) }
  }

  const updatePrice = async (g, price) => {
    try {
      await db.updateShared(C.gifts, g.id, { price: Number(price) })
      setToast(t('saved'))
    } catch (e) { setToast(`${t('error')}: ${e?.message || e?.details || 'تعذر تحديث السعر'}`) }
  }

  const updateImage = async (g, image) => {
    try {
      await db.updateShared(C.gifts, g.id, { image: image.trim() })
      setToast(t('saved'))
    } catch (e) { setToast(`${t('error')}: ${e?.message || e?.details || 'تعذر تحديث الصورة'}`) }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('manageGifts')}</h2>

      <div className={cardCls + ' space-y-3'}>
        <h3 className="text-sm font-semibold text-white">{t('addGift')}</h3>
        <div className="grid sm:grid-cols-4 gap-2.5">
          <Field label={t('giftIcon')}><Input value={form.icon} onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))} /></Field>
          <Field label={`${t('giftName')} (AR)`}><Input value={form.nameAr} onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))} /></Field>
          <Field label={`${t('giftName')} (EN)`}><Input value={form.nameEn} onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))} /></Field>
          <Field label={t('giftPrice')}><Input type="number" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} /></Field>
        </div>
        <Field label={t('giftImage')}>
          <Input value={form.image} onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))} dir="ltr" placeholder="https://…" />
        </Field>
        <Btn onClick={add} loading={busy}>{t('addGift')}</Btn>
      </div>

      {loading ? <Loading /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {(rows || []).map((g) => (
            <div key={g.id} className={cardCls + ' flex items-center gap-3'}>
              {g.image ? (
                <img src={g.image} alt="" className="w-9 h-9 object-contain rounded-lg shrink-0" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <span className="text-2xl">{g.icon}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">{lang === 'ar' ? g.nameAr : g.nameEn}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <input
                    type="number"
                    defaultValue={g.price}
                    onBlur={(e) => Number(e.target.value) !== Number(g.price) && updatePrice(g, e.target.value)}
                    className="w-16 rounded-lg bg-[#151a2c] border border-white/10 px-2 py-1 text-xs text-white"
                  />
                  <span className="text-[10px] text-violet-300/40">C</span>
                </div>
                <input
                  defaultValue={g.image || ''}
                  onBlur={(e) => (e.target.value || '') !== (g.image || '') && updateImage(g, e.target.value)}
                  placeholder="https://…"
                  dir="ltr"
                  className="mt-1 w-full rounded-lg bg-[#151a2c] border border-white/10 px-2 py-1 text-[10px] text-white placeholder:text-violet-300/30"
                />
              </div>
              <button
                onClick={() => toggle(g)}
                className={`text-[10px] font-bold rounded-lg px-2 py-1 ${g.hidden ? 'bg-white/5 text-violet-200/40' : 'bg-emerald-500/20 text-emerald-300'}`}
              >
                {g.hidden ? t('hidden') : t('visible')}
              </button>
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}

// ── The rails coins are bought through (owner-managed) ──────
export function PaymentMethodsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.paymentMethods, { limit: 40 })
  const [form, setForm] = useState({ nameAr: '', nameEn: '', account: '', detailAr: '', detailEn: '', order: '' })
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const add = async () => {
    if (!form.nameAr && !form.nameEn) return
    setBusy(true)
    try {
      await db.insertShared(C.paymentMethods, {
        nameAr: form.nameAr,
        nameEn: form.nameEn,
        account: form.account,
        detailAr: form.detailAr,
        detailEn: form.detailEn,
        order: Number(form.order) || (rows || []).length + 1,
        hidden: false,
      }, undefined, { visibleTo: 'public', groupId: GROUP })
      await logAudit('payment_method.create', form, profile)
      setForm({ nameAr: '', nameEn: '', account: '', detailAr: '', detailEn: '', order: '' })
      setToast(t('saved'))
    } catch { setToast(t('error')) } finally { setBusy(false) }
  }

  const toggle = async (m) => {
    try {
      await db.updateShared(C.paymentMethods, m.id, { hidden: !m.hidden })
      setToast(t('saved'))
    } catch { setToast(t('error')) }
  }

  const saveField = async (m, field, value) => {
    try {
      await db.updateShared(C.paymentMethods, m.id, { [field]: value })
      setToast(t('saved'))
    } catch { setToast(t('error')) }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('managePaymentMethods')}</h2>
      <p className="text-[11px] text-violet-300/50">{t('paymentMethodsNote')}</p>

      <div className={cardCls + ' space-y-3'}>
        <h3 className="text-sm font-semibold text-white">{t('addPaymentMethod')}</h3>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('methodName')} (AR)`}><Input value={form.nameAr} onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))} /></Field>
          <Field label={`${t('methodName')} (EN)`}><Input value={form.nameEn} onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))} /></Field>
        </div>
        <Field label={t('methodAccount')}>
          <Input value={form.account} onChange={(e) => setForm((f) => ({ ...f, account: e.target.value }))} dir="ltr" />
        </Field>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('methodInstructions')} (AR)`}><Input value={form.detailAr} onChange={(e) => setForm((f) => ({ ...f, detailAr: e.target.value }))} /></Field>
          <Field label={`${t('methodInstructions')} (EN)`}><Input value={form.detailEn} onChange={(e) => setForm((f) => ({ ...f, detailEn: e.target.value }))} /></Field>
        </div>
        <Btn onClick={add} loading={busy}>{t('addPaymentMethod')}</Btn>
      </div>

      {loading ? <Loading /> : (rows || []).length === 0 ? (
        <Card><Empty icon={CreditCard} title={t('noPaymentMethods')} /></Card>
      ) : (
        <div className="grid gap-2">
          {(rows || []).map((m) => (
            <div key={m.id} className={cardCls + ' space-y-2'}>
              <div className="flex items-center gap-3 flex-wrap">
                <p className="text-sm font-semibold text-white flex-1 min-w-0 truncate">
                  {lang === 'ar' ? (m.nameAr || m.nameEn) : (m.nameEn || m.nameAr)}
                </p>
                <button
                  onClick={() => toggle(m)}
                  className={`text-[10px] font-bold rounded-lg px-2 py-1 ${m.hidden ? 'bg-white/5 text-violet-200/40' : 'bg-emerald-500/20 text-emerald-300'}`}
                >
                  {m.hidden ? t('hidden') : t('visible')}
                </button>
              </div>
              <input
                defaultValue={m.account || ''}
                onBlur={(e) => (e.target.value || '') !== (m.account || '') && saveField(m, 'account', e.target.value)}
                placeholder={t('methodAccount')}
                dir="ltr"
                className="w-full rounded-lg bg-[#151a2c] border border-white/10 px-2.5 py-1.5 text-[11px] text-white placeholder:text-violet-300/30"
              />
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}

// ── Send a notification to everyone, or to one account ──────
export function NotifySection({ profile }) {
  const { t } = useLang()
  const { data: profiles, loading } = useLiveShared(C.profiles, { limit: 500 })
  const [form, setForm] = useState({ titleAr: '', titleEn: '', bodyAr: '', bodyEn: '', userId: 'all' })
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const people = (profiles || []).slice().sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')))

  const send = async () => {
    if (!form.titleAr && !form.titleEn) { setToast(t('required')); return }
    const targets = form.userId === 'all' ? people : people.filter((p) => p.id === form.userId)
    if (targets.length === 0) { setToast(t('noResults')); return }
    setBusy(true)
    let sent = 0
    try {
      for (const p of targets.slice(0, 200)) {
        await notify(p.id, {
          type: 'info',
          titleAr: form.titleAr || form.titleEn,
          titleEn: form.titleEn || form.titleAr,
          bodyAr: form.bodyAr || form.bodyEn,
          bodyEn: form.bodyEn || form.bodyAr,
          link: '',
        })
        sent += 1
      }
      await logAudit('notify.send', { sent, all: form.userId === 'all' }, profile)
      setForm((f) => ({ ...f, titleAr: '', titleEn: '', bodyAr: '', bodyEn: '' }))
      setToast(`${t('notificationsSent')} ${sent}`)
    } catch { setToast(t('error')) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <h2 className="font-display text-xl font-bold text-white">{t('adminNotifications')}</h2>
      <div className={cardCls + ' space-y-3'}>
        <Field label={t('audience')}>
          <Select value={form.userId} onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}>
            <option value="all">{t('audienceAll')} ({people.length})</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.displayName} (@{p.username})</option>
            ))}
          </Select>
        </Field>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('notifTitle')} (AR)`}><Input value={form.titleAr} onChange={(e) => setForm((f) => ({ ...f, titleAr: e.target.value }))} /></Field>
          <Field label={`${t('notifTitle')} (EN)`}><Input value={form.titleEn} onChange={(e) => setForm((f) => ({ ...f, titleEn: e.target.value }))} /></Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <Field label={`${t('notifBody')} (AR)`}><Input value={form.bodyAr} onChange={(e) => setForm((f) => ({ ...f, bodyAr: e.target.value }))} /></Field>
          <Field label={`${t('notifBody')} (EN)`}><Input value={form.bodyEn} onChange={(e) => setForm((f) => ({ ...f, bodyEn: e.target.value }))} /></Field>
        </div>
        <Btn onClick={send} loading={busy || loading}><Bell size={15} /> {t('sendNotification')}</Btn>
      </div>
      <Toast message={toast} />
    </div>
  )
}

// ── Support threads written by users ───────────────────────
export function SupportSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.support, { limit: 200, order: '-createdAt' })
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [openId, setOpenId] = useState(null)
  const [reply, setReply] = useState('')

  const answer = async (row, status) => {
    setBusy(row.id)
    try {
      await db.updateShared(C.support, row.id, {
        reply,
        status,
        repliedAt: new Date().toISOString(),
        repliedBy: auth.getCurrentUser()?.id || null,
      })
      await notify(row.userId, {
        type: 'security',
        titleAr: 'رد من الدعم',
        titleEn: 'Reply from support',
        bodyAr: reply || t('ticketClosed'),
        bodyEn: reply || t('ticketClosed'),
        link: '/settings',
      })
      await logAudit('support.reply', { id: row.id, status }, profile)
      setOpenId(null)
      setReply('')
      setToast(t('supportReplySent'))
    } catch { setToast(t('error')) } finally { setBusy('') }
  }

  const tone = (s) => (s === 'closed' ? 'slate' : s === 'answered' ? 'green' : 'gold')
  const label = (s) => (s === 'closed' ? t('ticketClosed') : s === 'answered' ? t('ticketAnswered') : t('ticketOpen'))

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('adminSupport')}</h2>
      {loading ? <Loading /> : (rows || []).length === 0 ? (
        <Card><Empty icon={LifeBuoy} title={t('noTickets')} /></Card>
      ) : (
        <div className="grid gap-2">
          {(rows || []).map((row) => (
            <div key={row.id} className={cardCls + ' space-y-2'}>
              <div className="flex items-start gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{row.subject || '—'}</p>
                  <p className="text-[11px] text-violet-300/50">
                    {row.userName || String(row.userId || '').slice(0, 8)} · {fmtDate(row.createdAt, lang)}
                  </p>
                  <p className="text-xs text-violet-100/70 mt-1 whitespace-pre-wrap break-words">{row.body}</p>
                  {row.reply ? (
                    <p className="text-[11px] text-emerald-300/80 mt-1.5">{t('replyLabel')}: {row.reply}</p>
                  ) : null}
                </div>
                <Badge tone={tone(row.status)}>{label(row.status)}</Badge>
              </div>
              {openId === row.id ? (
                <div className="space-y-2">
                  <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('replyLabel')} />
                  <div className="flex gap-2">
                    <Btn variant="soft" className="flex-1" onClick={() => { setOpenId(null); setReply('') }}>{t('cancel')}</Btn>
                    <Btn className="flex-1" loading={busy === row.id} onClick={() => answer(row, 'answered')}>
                      <Send size={14} /> {t('sendReply')}
                    </Btn>
                    <Btn variant="danger" loading={busy === row.id} onClick={() => answer(row, 'closed')}>{t('closeTicket')}</Btn>
                  </div>
                </div>
              ) : (
                <Btn
                  variant="soft"
                  className="!min-h-[32px] !px-3 !text-[11px]"
                  onClick={() => { setOpenId(row.id); setReply(row.reply || '') }}
                >
                  <MessageSquare size={13} /> {t('sendReply')}
                </Btn>
              )}
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}

export function ReportsSection({ profile }) {
  const { t, lang } = useLang()
  const { data: rows, loading } = useLiveShared(C.reports, { limit: 200, order: '-createdAt' })
  const [toast, setToast] = useState('')

  const resolve = async (r) => {
    try {
      await db.updateShared(C.reports, r.id, { status: 'resolved', resolvedAt: new Date().toISOString() })
      await logAudit('report.resolve', { reportId: r.id }, profile)
      setToast(t('saved'))
    } catch { setToast(t('error')) }
  }

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">{t('manageReports')}</h2>
      {loading ? <Loading /> : (rows || []).length === 0 ? <Card><Empty icon={Flag} title={t('noReports')} /></Card> : (
        <div className="grid gap-2">
          {(rows || []).map((r) => (
            <div key={r.id} className={cardCls + ' flex items-center gap-3 flex-wrap'}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{r.targetName || r.targetId?.slice(0, 8)}</p>
                <p className="text-[11px] text-violet-300/50">{t('reportReason')}: {r.reason}</p>
                <p className="text-[10px] text-violet-300/35 mt-0.5">{t('reporter')}: <span dir="ltr">{r.reporterName || '—'}</span></p>
              </div>
              <span className="text-[10px] text-violet-300/40">{fmtDate(r.createdAt, lang)}</span>
              <Badge tone={r.status === 'resolved' ? 'green' : 'gold'}>{r.status === 'resolved' ? t('resolvedLabel') : t('pPending')}</Badge>
              {r.status !== 'resolved' ? (
                <Btn className="!min-h-[32px] !px-3 !text-[11px]" onClick={() => resolve(r)}>{t('resolve')}</Btn>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}
