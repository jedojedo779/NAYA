import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  MessageCircle, Phone, Video, Gift, Flag, Ban, Star, MapPin, CalendarDays,
  Wallet as WalletIcon, Pencil, ShieldCheck, Check, ChevronRight, ShoppingBag, PhoneCall, ArrowDownRight, Camera,
} from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { db } from '../lib/db'
import { messaging } from '../lib/messaging'
import { auth } from '../lib/auth'
import {
  C, GROUP, getWallet, loadSettings, blockUser, unblockUser, blockedIds, logAudit, saveProfile,
} from '../hooks/data'
import { startCall } from '../hooks/calls'
import { publishGiftWall, syncGiftWall } from '../hooks/giftWall'
import GiftPicker from '../components/GiftPicker'
import GiftEffect from '../components/GiftEffect'
import AvatarPicker from '../components/AvatarPicker'
import { Avatar, Card, Btn, Badge, Coin, Modal, Field, Input, Textarea, Loading, Toast, Empty } from '../components/ui'

export default function UserProfile({ profile, self = false }) {
  const { userId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const targetId = self ? me?.id : userId
  const isSelf = self || targetId === me?.id

  const [person, setPerson] = useState(isSelf ? profile : null)
  const [service, setService] = useState(null)
  const [loading, setLoading] = useState(!isSelf)
  const [wallet, setWallet] = useState({ balance: 0, earnings: 0 })
  const [settings, setSettings] = useState(null)
  const [blocked, setBlocked] = useState(false)
  const [giftOpen, setGiftOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [confirmType, setConfirmType] = useState(null)
  const [toast, setToast] = useState('')
  const [starting, setStarting] = useState('')
  const [burst, setBurst] = useState(null)
  // my own host application, so the profile states the status instead of just
  // offering the form again
  const [myApp, setMyApp] = useState(null)

  const { data: callRows } = useLiveShared(C.calls, { limit: 100 })
  const { data: giftTxRows } = useLiveShared(C.giftTx, { limit: 120, order: '-createdAt' })
  // the public gift wall — no sender identity, no price (see the gift write path)
  const { data: wallRows } = useLiveShared(C.giftWall, { limit: 200, order: '-createdAt' })
  useEffect(() => {
    let alive = true
    setLoading(true)
    const load = async () => {
      try {
        const p = isSelf ? profile : await db.getShared(C.profiles, targetId)
        if (!alive) return
        setPerson(p)
        const [svc, st, appRow] = await Promise.all([
          db.getShared(C.hostProfiles, targetId).catch(() => null),
          db.getShared(C.hostStatus, targetId).catch(() => null),
          isSelf ? db.getShared(C.hostApps, targetId).catch(() => null) : Promise.resolve(null),
        ])
        if (alive) setService(svc ? { ...svc, available: st ? !!st.available : !!svc.available } : svc)
        if (alive) setMyApp(appRow || null)
        if (me) {
          const w = await getWallet(me.id)
          if (alive) setWallet(w)
          const bl = await blockedIds()
          if (alive) setBlocked(bl.includes(targetId))
        }
        const s = await loadSettings()
        if (alive) setSettings(s)
        // gifts are published at send time; this pass is the reconcile / retry: it
        // fills in anything the wall is missing from the private record (insert-only,
        // stable ids, and only while the switch is on)
        if (isSelf && p && p.showGifts !== false) publishGiftWall(targetId).catch(() => {})
      } finally {
        if (alive) setLoading(false)
      }
    }
    if (targetId) load()
    return () => { alive = false }
  }, [targetId, isSelf, me?.id])

  // a call request coming from the public browse screen opens the confirmation sheet
  useEffect(() => {
    const wanted = location.state?.call
    if (wanted && service && service.available && !isSelf && !blocked) setConfirmType(wanted)
  }, [location.state, service, isSelf, blocked])

  if (loading) return <Loading label={t('loading')} />
  if (!person) return <Card><Empty icon={ShieldCheck} title={t('noResults')} /></Card>

  const myCalls = (callRows || []).filter((c) => c.callerId === targetId || c.calleeId === targetId)
  // gifts arrive on the recipient's own record — shown here for the owner of the
  // account, never handed to other visitors (the rows stay private to both sides)
  const receivedGifts = (giftTxRows || []).filter((g) => g.toId === targetId)

  // video calls only: an approved account is priced per minute of video
  const videoRate = Number(service?.priceVideo ?? settings?.videoRate ?? 0)
  const rate = () => videoRate
  const giftsPublic = person?.showGifts !== false
  const giftWall = (wallRows || []).filter((g) => g.toId === targetId)
  const eligible = !!service && person.allowCalls !== false
  const reachable = eligible && !!service.available && !blocked

  const openChat = async () => {
    try {
      const ch = await messaging.createDM(targetId)
      navigate(`/messages/${ch.id}`)
    } catch { setToast(t('error')) }
  }

  const requestCall = (type) => {
    if (!eligible) return setToast(t('callNotEligible'))
    if (!service.available) return setToast(t('notAvailableForCalls'))
    if (blocked) return setToast(t('blocked'))
    setConfirmType(type)
  }

  const doCall = async (type) => {
    const cost = rate(type)
    if (wallet.balance < cost) { setConfirmType(null); return setToast(t('insufficientCoins')) }
    setStarting(type)
    try {
      await startCall({ caller: { ...me, displayName: profile?.displayName, avatarUrl: profile?.avatarUrl }, callee: person, type, rate: cost })
      setConfirmType(null)
      setToast(t('callRequestSent'))
      navigate('/calls')
    } catch (e) {
      // the call path refuses a target the server does not consider an active host
      if (e?.code === 'NOT_HOST') setToast(t('callNotEligible'))
      else if (e?.code === 'NOT_AVAILABLE') setToast(t('notAvailableForCalls'))
      else setToast(t('error'))
    } finally {
      setStarting('')
    }
  }

  const toggleBlock = async () => {
    try {
      if (blocked) { await unblockUser(targetId); setBlocked(false) }
      else { await blockUser(targetId); setBlocked(true); setToast(t('blocked')) }
    } catch { setToast(t('error')) }
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <Card className="relative overflow-hidden !p-0">
        <div className="h-28 md:h-36 bg-gradient-to-br from-violet-600/40 via-fuchsia-600/25 to-indigo-700/30 relative">
          <div className="absolute inset-0 opacity-40 naya-glow" />
        </div>
        <div className="px-5 pb-5 -mt-10">
          <div className="flex flex-col md:flex-row md:items-end gap-4">
            <Avatar src={person.avatarUrl} name={person.displayName} size={92} ring />
            <div className="flex-1 min-w-0 pb-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl font-extrabold text-white">{person.displayName}</h1>
                {blocked ? <Badge tone="rose"><Ban size={10} /> {t('blocked')}</Badge> : null}
              </div>
              <p className="text-sm text-violet-300/70" dir="ltr">@{person.username}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {isSelf ? (
                <Btn onClick={() => setEditOpen(true)} variant="soft"><Pencil size={15} /> {t('editProfile')}</Btn>
              ) : (
                <>
                  <Btn onClick={openChat} disabled={blocked}><MessageCircle size={15} /> {t('message')}</Btn>
                  <Btn onClick={() => setGiftOpen(true)} variant="gold" disabled={blocked}><Gift size={15} /> {t('sendGift')}</Btn>
                </>
              )}
            </div>
          </div>

          {person.bio ? <p className="mt-4 text-sm leading-relaxed text-violet-100/70">{person.bio}</p> : null}

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-violet-200/60">
            <span className="inline-flex items-center gap-1.5"><MapPin size={13} /> {person.country || '—'}</span>
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} /> {t('memberSince')} {new Date(person.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}</span>
            {eligible && service?.rating ? <span className="inline-flex items-center gap-1.5 text-amber-200"><Star size={13} /> {t('rating')} {service.rating}</span> : null}
            <span className="inline-flex items-center gap-1.5"><Phone size={13} /> {myCalls.length} {t('callsCount')}</span>
          </div>

          {eligible ? (
            <div className="mt-4 rounded-2xl naya-soft p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${service.available ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className="text-sm font-semibold text-white">{service.available ? t('availableForCalls') : t('notAvailableForCalls')}</span>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-violet-200/70">{t('videoCall')}: <b className="text-amber-200">{videoRate} C</b> / {t('minuteShort')}</span>
              </div>
            </div>
          ) : !isSelf ? (
            <div className="mt-4 rounded-2xl border border-violet-500/15 p-4 text-xs text-violet-200/50">
              {t('notAvailableForCalls')}
            </div>
          ) : null}

          {!isSelf ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn variant="soft" onClick={() => requestCall('video')} disabled={!reachable || starting === 'video'}>
                <Video size={15} /> {t('videoCall')}
              </Btn>
              <Btn variant="ghost" onClick={() => setReportOpen(true)}><Flag size={15} /> {t('report')}</Btn>
              <Btn variant={blocked ? 'soft' : 'danger'} onClick={toggleBlock}>
                <Ban size={15} /> {blocked ? t('unblock') : t('block')}
              </Btn>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <StatBox icon={WalletIcon} label={t('balance')} value={<Coin value={wallet.balance} />} />
              <StatBox icon={ArrowDownRight} label={t('earningsBalance')} value={<Coin value={wallet.earnings} />} />
              <StatBox icon={Phone} label={t('callsCount')} value={myCalls.length} />
            </div>
          )}
        </div>
      </Card>

      {isSelf ? (
        <Card>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Gift size={15} className="text-fuchsia-300" /> {t('giftsReceived')}
            </h3>
            <div className="flex items-center gap-2">
              <Badge tone="violet">{receivedGifts.length}</Badge>
              {!giftsPublic ? <Badge tone="slate">{t('privacyGiftsOff')}</Badge> : null}
            </div>
          </div>
          {receivedGifts.length === 0 ? (
            <p className="text-xs text-violet-200/50">{t('noGiftsReceived')}</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {receivedGifts.slice(0, 12).map((g) => (
                <div key={g.id} className="rounded-xl naya-soft p-2.5 text-center">
                  {giftArt(g)}
                  <p className="text-[10px] font-semibold text-white truncate mt-1">{giftName(g, lang)}</p>
                  <p className="text-[9px] text-violet-300/50 truncate">{g.fromName || '—'}</p>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-violet-300/40 mt-3 leading-relaxed">
            {giftsPublic ? t('giftWallNote') : t('giftsHiddenNote')}
          </p>
        </Card>
      ) : giftsPublic && giftWall.length > 0 ? (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Gift size={15} className="text-fuchsia-300" /> {t('giftsOnProfile')}
            </h3>
            <Badge tone="violet">{giftWall.length}</Badge>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {giftWall.slice(0, 12).map((g) => (
              <div key={g.id} className="rounded-xl naya-soft p-2.5 text-center">
                {giftArt(g)}
                <p className="text-[10px] font-semibold text-white truncate mt-1">{giftName(g, lang)}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* services — moved here from the landing page */}
      <Card className="!p-2">
        <p className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wider text-violet-300/50 uppercase">{t('servicesTitle')}</p>
        <ServiceRow
          icon={MessageCircle}
          label={t('navMessages')}
          hint={t('noMessagesSub')}
          onClick={() => (isSelf ? navigate('/messages') : openChat())}
        />
        <ServiceRow
          icon={PhoneCall}
          label={t('navCalls')}
          hint={`${t('videoCall')} — ${videoRate} C ${t('perMinute')}`}
          onClick={() => (isSelf ? navigate('/calls') : requestCall('video'))}
        />
        <ServiceRow
          icon={ShoppingBag}
          label={t('navWallet')}
          hint={`${t('balance')}: ${wallet.balance} ${t('coins')}`}
          onClick={() => navigate('/wallet')}
          last
        />
      </Card>

      {isSelf ? (
        <Card>
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-white text-sm flex items-center gap-2">
                <PhoneCall size={15} className="text-violet-300" /> {t('hostStatusTitle')}
              </h3>
              <p className="text-xs text-violet-200/50 mt-1 max-w-lg leading-relaxed">
                {service
                  ? (service.suspended ? t('hostSuspendedNotice') : t('hostStatusApprovedDesc'))
                  : myApp?.status === 'pending' ? t('hostStatusPendingDesc')
                  : myApp?.status === 'rejected' ? t('hostStatusRejectedDesc')
                  : myApp?.status === 'more_info' ? t('hostStatusMoreInfoDesc')
                  : t('hostStatusNoneDesc')}
              </p>
              {service ? (
                <p className="text-[11px] text-violet-300/40 mt-1.5">{t('withdrawable')}: {wallet.earnings} {t('coins')}</p>
              ) : null}
              {!service && myApp?.status === 'rejected' && myApp?.adminNote ? (
                <p className="text-[11px] text-rose-200/80 mt-1.5">{t('rejectionReasonLabel')}: {myApp.adminNote}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone={service ? (service.suspended ? 'rose' : 'green') : myApp?.status === 'rejected' ? 'rose' : myApp?.status ? 'gold' : 'slate'}>
                {service
                  ? (service.suspended ? t('hostStoppedBadge') : t('hostStatusApproved'))
                  : myApp?.status === 'rejected' ? t('hostStatusRejected')
                  : myApp?.status === 'pending' ? t('hostStatusPending')
                  : myApp?.status === 'more_info' ? t('hostStatusMoreInfo')
                  : t('hostStatusNone')}
              </Badge>
              <Btn variant="soft" onClick={() => navigate('/host')}>
                {service ? t('hostDashboard') : t('applyHost')}
              </Btn>
            </div>
          </div>
        </Card>
      ) : null}
      <GiftPicker
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        toUserId={targetId}
        toName={person.displayName}
        onSent={(gift) => {
          if (!gift) return
          setBurst({
            at: Date.now(),
            icon: gift.icon,
            image: gift.image,
            name: lang === 'ar' ? (gift.nameAr || gift.nameEn) : (gift.nameEn || gift.nameAr),
          })
        }}
      />
      <GiftEffect burst={burst} />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} target={{ id: targetId, name: person.displayName }} onDone={() => setToast(t('reportSent'))} />
      {isSelf ? <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} profile={person} onSaved={(p) => { setPerson(p); setToast(t('saved')) }} /> : null}

      <Modal open={!!confirmType} onClose={() => setConfirmType(null)} title={t('confirmCall')}>
        {confirmType ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-2xl naya-soft p-4">
              <Avatar src={person.avatarUrl} name={person.displayName} size={46} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{person.displayName}</p>
                <p className="text-[11px] text-violet-300/60">{t('videoCall')}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#120d22] border border-violet-500/15 p-3">
                <p className="text-[11px] text-violet-200/50">{t('costPerMinute')}</p>
                <p className="font-display font-extrabold text-amber-200 text-lg mt-0.5">{rate(confirmType)} C</p>
              </div>
              <div className="rounded-xl bg-[#120d22] border border-violet-500/15 p-3">
                <p className="text-[11px] text-violet-200/50">{t('balance')}</p>
                <p className="font-display font-extrabold text-white text-lg mt-0.5 flex items-center gap-1.5"><Coin value={wallet.balance} /></p>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-violet-100/60">{t('confirmCallText')}</p>
            {wallet.balance < rate(confirmType) ? (
              <p className="text-[11px] text-rose-300">{t('insufficientCoins')}</p>
            ) : null}
            <div className="flex gap-2">
              <Btn variant="soft" className="flex-1" onClick={() => setConfirmType(null)}>{t('cancel')}</Btn>
              <Btn className="flex-1" loading={!!starting} onClick={() => doCall(confirmType)}>{t('startCall')}</Btn>
            </div>
          </div>
        ) : null}
      </Modal>

      <Toast message={toast} />
    </div>
  )
}

function giftArt(g) {
  return g.image ? (
    <img src={g.image} alt="" className="w-9 h-9 object-contain mx-auto" loading="lazy" referrerPolicy="no-referrer" />
  ) : (
    <div className="text-2xl leading-none">{g.icon || '🎁'}</div>
  )
}

function giftName(g, lang) {
  return lang === 'ar' ? (g.nameAr || g.nameEn || '') : (g.nameEn || g.nameAr || '')
}

function ServiceRow({ icon: Icon, label, hint, onClick, last = false }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-3 text-start rounded-xl hover:bg-violet-500/10 min-h-[54px] ${last ? '' : 'border-b border-violet-500/10'}`}
    >
      <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500/25 to-fuchsia-500/15 grid place-items-center shrink-0">
        <Icon size={16} className="text-violet-200" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="block text-[11px] text-violet-300/50 truncate">{hint}</span>
      </span>
      <ChevronRight size={15} className="text-violet-300/30 rtl:rotate-180 shrink-0" />
    </button>
  )
}

function StatBox({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl bg-[#120d22] border border-violet-500/15 p-3.5">
      <Icon size={15} className="text-violet-300 mb-1.5" />
      <p className="text-[11px] text-violet-200/50">{label}</p>
      <p className="font-display font-extrabold text-white text-lg mt-0.5">{value}</p>
    </div>
  )
}

export function ReportModal({ open, onClose, target, onDone }) {
  const { t, lang } = useLang()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const reasons = [
    { ar: 'مضايقة أو تحرش', en: 'Harassment or abuse' },
    { ar: 'احتيال أو نصب', en: 'Fraud or scam' },
    { ar: 'حساب مزيف', en: 'Fake account' },
    { ar: 'محتوى غير لائق', en: 'Inappropriate content' },
    { ar: 'سبب آخر', en: 'Other' },
  ]
  const send = async () => {
    if (!reason) return
    setBusy(true)
    try {
      const me = auth.getCurrentUser()
      await db.insertShared(C.reports, {
        reporterId: me?.id || null,
        reporterName: auth.getCurrentUser()?.email || '',
        targetId: target.id,
        targetName: target.name || '',
        reason,
        status: 'open',
      }, undefined, { groupId: GROUP, visibleTo: 'creator-and-admin' })
      await logAudit('report.create', { targetId: target.id, reason })
      onDone?.()
      setReason('')
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('report')}>
      <div className="space-y-2">
        {reasons.map((r) => (
          <button
            key={r.en}
            onClick={() => setReason(r.en)}
            className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm text-start ${reason === r.en ? 'border-violet-400/60 bg-violet-500/10 text-white' : 'border-violet-500/15 text-violet-100/70'}`}
          >
            {lang === 'ar' ? r.ar : r.en}
            {reason === r.en ? <Check size={15} className="text-violet-300" /> : null}
          </button>
        ))}
      </div>
      <Btn onClick={send} loading={busy} disabled={!reason} className="w-full mt-4">{t('send')}</Btn>
    </Modal>
  )
}

function EditProfileModal({ open, onClose, profile, onSaved }) {
  const { t, lang } = useLang()
  const [form, setForm] = useState({
    displayName: profile?.displayName || '',
    username: profile?.username || '',
    bio: profile?.bio || '',
    country: profile?.country || '',
    age: profile?.age || '',
    avatarUrl: profile?.avatarUrl || '',
    showOnline: profile?.showOnline !== false,
    allowCalls: profile?.allowCalls !== false,
    allowMessages: profile?.allowMessages !== false,
    showGifts: profile?.showGifts !== false,
  })
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerView, setPickerView] = useState('library')
  const [warn, setWarn] = useState('')
  const openPicker = (view) => { setPickerView(view); setPickerOpen(true) }
  useEffect(() => {
    if (open) setForm((f) => ({ ...f, ...profile }))
  }, [open, profile])
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const submit = async () => {
    setBusy(true)
    try {
      const wasPublic = profile?.showGifts !== false
      const willBePublic = form.showGifts !== false
      const row = await saveProfile(form)
      // the switch acts on the data, not on the screen: turning it off withdraws the
      // public copies (this explicit tap is the only place that happens), turning it
      // back on republishes them from the private history under the same ids
      if (wasPublic !== willBePublic) {
        const me = auth.getCurrentUser()
        if (me?.id) {
          try {
            await syncGiftWall(me.id, willBePublic)
            setWarn('')
          } catch {
            // turning it off is the direction that must never silently half-succeed
            if (!willBePublic) setWarn(t('giftsHideFailed'))
          }
        }
      }
      onSaved?.({ ...profile, ...row })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('editProfile')}>
      <div className="space-y-3.5">
        <div className="rounded-2xl naya-soft p-3.5 space-y-3">
          <div className="flex items-center gap-3.5">
            <Avatar src={form.avatarUrl} name={form.displayName} size={62} ring />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">{t('changeAvatar')}</p>
              <p className="text-[11px] text-violet-200/45 mt-0.5">{t('avatarHint')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openPicker('library')}
              className="rounded-xl naya-btn px-3 py-2 text-[11px] font-bold text-white min-h-[38px]"
            >
              {t('avatarLibraryBtn')}
            </button>
            <button
              type="button"
              onClick={() => openPicker('upload')}
              className="rounded-xl border border-violet-500/30 px-3 py-2 text-[11px] font-bold text-violet-100 inline-flex items-center gap-1.5 min-h-[38px]"
            >
              <Camera size={12} /> {t('avatarUploadBtn')}
            </button>
          </div>
        </div>
        <Field label={t('displayName')}><Input value={form.displayName} onChange={set('displayName')} /></Field>
        <Field label={t('username')}><Input value={form.username} onChange={set('username')} dir="ltr" /></Field>
        <Field label={t('bio')}><Textarea rows={3} value={form.bio} onChange={set('bio')} /></Field>
        <Field label={t('country')}><Input value={form.country} onChange={set('country')} /></Field>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-violet-200/70">{t('privacy')}</p>
          {[
            ['showOnline', 'showOnline'],
            ['allowCalls', 'allowCalls'],
            ['allowMessages', 'allowMessages'],
            ['showGifts', 'showGifts'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setForm((f) => ({ ...f, [k]: !f[k] }))}
              className="w-full flex items-center justify-between rounded-xl border border-violet-500/15 px-3.5 py-2.5 text-sm text-violet-100/80"
            >
              {t(label)}
              <span className={`w-10 h-6 rounded-full p-0.5 transition ${form[k] ? 'bg-violet-500' : 'bg-white/10'}`}>
                <span className={`block w-5 h-5 rounded-full bg-white transition ${form[k] ? (lang === 'ar' ? '-translate-x-4' : 'translate-x-4') : ''}`} />
              </span>
            </button>
          ))}
        </div>
        <AvatarPicker
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          initialView={pickerView}
          value={form.avatarUrl}
          onPick={(v) => setForm((f) => ({ ...f, avatarUrl: v, avatarId: v.slice(3) }))}
          onSkip={() => setForm((f) => ({ ...f, avatarUrl: '', avatarId: '' }))}
        />
        {warn ? <p className="text-[11px] text-rose-300 leading-relaxed">{warn}</p> : null}
        <Btn onClick={submit} loading={busy} className="w-full">{t('save')}</Btn>
      </div>
    </Modal>
  )
}
