import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Phone, PhoneIncoming, PhoneOutgoing, PhoneMissed, PhoneOff, Mic, MicOff, Camera, CameraOff, Info, Video, Gift } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { auth } from '../lib/auth'
import { C, fmtDate, fmtTime, fmtDuration, loadSettings } from '../hooks/data'
import { acceptCall, cancelCall, declineCall, endCall, isStaleRinging, markCallConnected } from '../hooks/calls'
import { useWebRTC, clearSignals } from '../hooks/webrtc'
import { Avatar, Card, Btn, Badge, Empty, Loading, Spinner, Coin } from '../components/ui'
import GiftPicker from '../components/GiftPicker'
import GiftEffect from '../components/GiftEffect'

export default function Calls() {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const { data: rows, loading } = useLiveShared(C.calls, { limit: 100, order: '-createdAt' })
  const [activeId, setActiveId] = useState(null)
  const [busy, setBusy] = useState(false)
  // the owner's call switches are read here: pausing calls is a real gate, not a label
  const [policy, setPolicy] = useState(null)
  useEffect(() => { loadSettings().then(setPolicy).catch(() => setPolicy(null)) }, [])

  const calls = useMemo(
    () => (rows || []).filter((c) => c.callerId === me?.id || c.calleeId === me?.id),
    [rows, me?.id],
  )

  // a request nobody answered stops ringing on screen instead of sitting there
  // forever; it stays in the history, marked as missed
  const incoming = calls.find((c) => c.calleeId === me?.id && c.status === 'ringing' && !isStaleRinging(c))
  const activeIncoming = calls.find((c) => c.callerId === me?.id && c.status === 'ringing' && !isStaleRinging(c))
  const live = calls.find((c) => c.status === 'active' && (c.callerId === me?.id || c.calleeId === me?.id))
  const roomCall = calls.find((c) => c.id === activeId && c.status === 'active') || live

  const accept = async () => {
    setBusy(true)
    try { await acceptCall(incoming) } catch { /* locked or already handled */ }
    finally { setBusy(false) }
  }

  if (roomCall) {
    return <CallRoom call={roomCall} me={me} onClose={() => setActiveId(null)} />
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold text-white">{t('callsTitle')}</h1>
        <Badge tone="slate">{t('perMinute')}: {t('coins')}</Badge>
      </div>

      {policy && (policy.callsEnabled === false || policy.callsMaintenance === true) ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-[11px] text-amber-100 leading-relaxed">
          {policy.callsEnabled === false
            ? t('callsDisabledByAdmin', 'مكالمات الفيديو متوقفة حاليًا من إدارة نايا.')
            : t('callsMaintenanceNotice', 'المكالمات متوقفة مؤقتًا للصيانة — ستعود قريبًا.')}
        </div>
      ) : null}

      {incoming ? (
        <Card className="border-rose-400/40 bg-gradient-to-br from-rose-500/15 to-fuchsia-500/10">
          <div className="flex items-center gap-3">
            <Avatar src={incoming.callerAvatar} name={incoming.callerName} size={54} ring />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-rose-200 uppercase tracking-wide">{t('incomingCall')}</p>
              <p className="text-base font-bold text-white truncate">{incoming.callerName}</p>
              <p className="text-[11px] text-violet-200/60">
                {incoming.type === 'video' ? t('videoCall') : t('legacyCall')} · {incoming.rate} {t('coins')}/{t('minuteShort')}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={accept} disabled={busy} className="w-12 h-12 rounded-full bg-emerald-500 grid place-items-center text-white naya-pulse">
                {busy ? <Spinner size={16} /> : <Phone size={19} />}
              </button>
              <button
                onClick={() => declineCall(incoming)}
                className="w-12 h-12 rounded-full bg-rose-500/90 grid place-items-center text-white"
              >
                <PhoneOff size={19} />
              </button>
            </div>
          </div>
        </Card>
      ) : null}

      {activeIncoming ? (
        <Card className="border-violet-400/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl naya-soft grid place-items-center"><Spinner size={16} /></div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">{t('ringing')}</p>
              <p className="text-[11px] text-violet-200/50">{activeIncoming.calleeName} · {activeIncoming.rate} {t('coins')}/{t('minuteShort')}</p>
            </div>
            <Btn variant="danger" onClick={() => cancelCall(activeIncoming)}>{t('cancel')}</Btn>
          </div>
        </Card>
      ) : null}

      <section>
        <h2 className="font-display font-bold text-white mb-3">{t('callHistory')}</h2>
        {loading ? <Loading label={t('loading')} /> : calls.length === 0 ? (
          <Card><Empty icon={Phone} title={t('noCalls')} /></Card>
        ) : (
          <div className="space-y-2">
            {calls.map((c) => {
              const mine = c.callerId === me?.id
              const otherName = mine ? c.calleeName : c.callerName
              const otherAvatar = mine ? c.calleeAvatar : c.callerAvatar
              const expired = isStaleRinging(c)
              const Icon = c.status === 'missed' || expired ? PhoneMissed : mine ? PhoneOutgoing : PhoneIncoming
              const tone = c.status === 'completed' ? 'text-emerald-300' : c.status === 'declined' || c.status === 'missed' || expired ? 'text-rose-300' : 'text-violet-300'
              const statusLabel = c.status === 'completed' ? t('completed') : c.status === 'declined' ? t('declined') : c.status === 'missed' || expired ? t('missed') : c.status === 'active' ? t('ongoing') : t('ringing')
              return (
                <div key={c.id} className="naya-card p-3.5 flex items-center gap-3">
                  <Avatar src={otherAvatar} name={otherName} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{otherName || t('user')}</p>
                    <p className="text-[11px] text-violet-200/50 flex items-center gap-1.5 flex-wrap">
                      <Icon size={12} className={tone} /> {statusLabel}
                      <span>·</span> {c.type === 'video' ? t('videoCall') : t('legacyCall')}
                      {c.durationSec ? <><span>·</span>{fmtDuration(c.durationSec)}</> : null}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-[11px] text-violet-300/50">{fmtDate(c.createdAt, lang)}</p>
                    {c.coinsSpent
                      ? <p className="text-[11px] text-amber-200 flex items-center justify-end gap-1">-<Coin value={c.coinsSpent} /></p>
                      : <p className="text-[11px] text-violet-300/30">{fmtTime(c.createdAt, lang)}</p>}
                  </div>
                  {c.status === 'active' && (
                    <Btn className="!min-h-[36px] !px-3 !text-xs" onClick={() => setActiveId(c.id)}>{t('open')}</Btn>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function CallRoom({ call, me, onClose }) {
  const { t } = useLang()
  const isCaller = call.callerId === me?.id
  const otherName = isCaller ? call.calleeName : call.callerName
  const otherAvatar = isCaller ? call.calleeAvatar : call.callerAvatar
  const videoRef = useRef(null)
  const remoteRef = useRef(null)
  const streamRef = useRef(null)
  const [localStream, setLocalStream] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(call.type === 'video')
  const [mediaError, setMediaError] = useState('')
  const [restart, setRestart] = useState(0)
  const [connLost, setConnLost] = useState(typeof navigator !== 'undefined' ? navigator.onLine === false : false)
  const [ending, setEnding] = useState(false)
  const [giftOpen, setGiftOpen] = useState(false)
  const [burst, setBurst] = useState(null)
  const [callPolicy, setCallPolicy] = useState(null)

  useEffect(() => { loadSettings().then(setCallPolicy).catch(() => setCallPolicy(null)) }, [])

  useEffect(() => {
    const start = call.startedAt ? new Date(call.startedAt).getTime() : Date.now()
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [call.startedAt])

  useEffect(() => {
    let cancelled = false
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          // video calls only: the camera is always requested
          video: { facingMode: 'user' },
        })
        if (cancelled) { stream.getTracks().forEach((tr) => tr.stop()); return }
        streamRef.current = stream
        setLocalStream(stream)
        if (videoRef.current) videoRef.current.srcObject = stream
        setMediaError('')
        // if the device drops the camera or the mic mid-call (screen lock, another app
        // grabbing it, a driver hiccup) the call re-acquires the devices instead of
        // going silently dead for the rest of the call
        stream.getTracks().forEach((track) => {
          track.addEventListener('ended', () => {
            if (cancelled) return
            setMediaError('restoring')
            setTimeout(() => { if (!cancelled) setRestart((n) => n + 1) }, 900)
          })
        })
      } catch (e) {
        if (!cancelled) setMediaError('denied')
      }
    }
    start()
    return () => {
      cancelled = true
      if (streamRef.current) streamRef.current.getTracks().forEach((tr) => tr.stop())
      streamRef.current = null
      setLocalStream(null)
    }
  }, [call.type, restart])

  // the on/off state of mic and camera survives a reconnect
  useEffect(() => {
    const s = streamRef.current
    if (!s) return
    s.getAudioTracks().forEach((tr) => { tr.enabled = mic })
    s.getVideoTracks().forEach((tr) => { tr.enabled = cam })
  }, [mic, cam, restart])

  useEffect(() => {
    const on = () => setConnLost(false)
    const off = () => setConnLost(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  const toggleMic = () => {
    const tracks = streamRef.current?.getAudioTracks() || []
    tracks.forEach((tr) => { tr.enabled = !mic })
    setMic((m) => !m)
  }
  const toggleCam = () => {
    const tracks = streamRef.current?.getVideoTracks() || []
    tracks.forEach((tr) => { tr.enabled = !cam })
    setCam((c) => !c)
  }

  const hangUp = async () => {
    setEnding(true)
    // the settlement needs to know whether media ever flowed: a call accepted but
    // never connected is closed without charging anyone
    try { await endCall(call, { connected: connectedRef.current, uiSeconds: elapsed }) } catch { /* ignore */ }
    try { await clearSignals(call.id, rtcRole) } catch { /* best effort */ }
    try { streamRef.current?.getTracks().forEach((tr) => tr.stop()) } catch { /* ignore */ }
    onClose()
  }

  // a gift can be sent while the call is running — the recipient id is the other side
  const otherId = isCaller ? call.calleeId : call.callerId

  // Real peer-to-peer video: the signalling rows and the ICE negotiation run here,
  // and 'connected' is only ever reported by the browser's own connection state.
  const rtcRole = isCaller ? 'caller' : 'callee'
  const { remoteStream, progress } = useWebRTC({
    callId: call.id,
    role: rtcRole,
    peerId: otherId,
    localStream,
    enabled: call.type === 'video',
  })

  // the settlement needs to know whether media ever flowed — 'connected' is a moment,
  // not a lasting state, so it is remembered for the whole call
  const connectedRef = useRef(false)
  useEffect(() => { if (progress === 'connected' && !connectedRef.current) { connectedRef.current = true; markCallConnected(call.id).catch(() => {}) } }, [progress, call.id])

  // the other person's picture, from their own camera
  useEffect(() => {
    if (remoteRef.current && remoteStream) remoteRef.current.srcObject = remoteStream
  }, [remoteStream])

  // the small self-view keeps its own stream across a camera restart
  useEffect(() => {
    if (videoRef.current && localStream) videoRef.current.srcObject = localStream
  }, [localStream, call.type])
  const sendGift = (gift) => {
    if (!gift) return
    setBurst({
      at: Date.now(),
      icon: gift.icon || '🎁',
      image: gift.image || '',
      name: gift.nameAr || gift.nameEn || '',
      from: t('giftEffectLabel'),
    })
  }

  const perMin = Number(call.rate) || 0
  const estCost = Math.max(1, Math.ceil(Math.max(elapsed, 1) / 60)) * perMin

  return (
    <div className="max-w-2xl mx-auto">
      <Card className="relative overflow-hidden !p-0">
        <div className="relative aspect-[4/5] md:aspect-[16/10] bg-[#0a0616]">
          {call.type === 'video' ? (
            <>
              {remoteStream ? (
                <video ref={remoteRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <div className="naya-float inline-block"><Avatar src={otherAvatar} name={otherName} size={96} ring /></div>
                    <p className="mt-3 font-display text-lg font-bold text-white">{otherName}</p>
                    <p className="mt-1 text-[11px] text-violet-200/60">
                      {progress === 'failed' ? t('rtcFailed') : progress === 'connected' ? t('rtcConnected') : t('rtcConnecting')}
                    </p>
                  </div>
                </div>
              )}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute bottom-24 end-3 w-24 h-32 md:w-28 md:h-36 rounded-2xl object-cover border border-white/20 shadow-2xl z-10 bg-black"
              />
            </>
          ) : (
            <div className="absolute inset-0 grid place-items-center">
              <div className="text-center">
                <div className="naya-float inline-block"><Avatar src={otherAvatar} name={otherName} size={112} ring /></div>
                <p className="mt-4 font-display text-xl font-bold text-white">{otherName}</p>
              </div>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0616] via-transparent to-[#0a0616]/60 pointer-events-none" />

          <div className="absolute top-3 inset-x-3 flex items-center justify-between">
            <Badge tone={progress === 'connected' ? 'green' : progress === 'failed' ? 'rose' : 'gold'}>
              <span className={`w-1.5 h-1.5 rounded-full ${progress === 'connected' ? 'bg-emerald-400' : progress === 'failed' ? 'bg-rose-400' : 'bg-amber-400 naya-pulse'}`} />
              {call.type === 'video'
                ? (progress === 'connected' ? t('rtcConnected') : progress === 'failed' ? t('rtcFailed') : t('rtcConnecting'))
                : t('ongoing')}
            </Badge>
            <span className="rounded-full bg-black/50 backdrop-blur px-3 py-1 text-xs font-bold text-white tabular-nums">{fmtDuration(elapsed)}</span>
          </div>

          {call.type === 'video' && !remoteStream ? (
            <div className="absolute bottom-24 inset-x-4 text-center">
              <p className="font-display text-lg font-bold text-white drop-shadow">{otherName}</p>
              <p className="text-[11px] text-violet-200/70">{t('callWith')} · {perMin} {t('coins')}/{t('minuteShort')}</p>
            </div>
          ) : null}

          <div className="absolute bottom-4 inset-x-4">
            <div className="rounded-2xl bg-black/45 backdrop-blur-md p-3 flex items-center justify-center gap-3">
              <button onClick={toggleMic} className={`w-12 h-12 rounded-full grid place-items-center ${mic ? 'naya-soft text-violet-100' : 'bg-rose-500/80 text-white'}`}>
                {mic ? <Mic size={19} /> : <MicOff size={19} />}
              </button>
              {call.type === 'video' ? (
                <button onClick={toggleCam} className={`w-12 h-12 rounded-full grid place-items-center ${cam ? 'naya-soft text-violet-100' : 'bg-rose-500/80 text-white'}`}>
                  {cam ? <Camera size={19} /> : <CameraOff size={19} />}
                </button>
              ) : null}
              {callPolicy?.giftsInCall !== false ? (
                <button
                  onClick={() => setGiftOpen(true)}
                  className="w-12 h-12 rounded-full grid place-items-center naya-soft text-amber-200"
                  aria-label={t('sendGift')}
                  title={t('sendGift')}
                >
                  <Gift size={19} />
                </button>
              ) : null}
              <button onClick={hangUp} disabled={ending} className="w-14 h-14 rounded-full bg-rose-500 grid place-items-center text-white shadow-lg">
                {ending ? <Spinner size={18} /> : <PhoneOff size={22} />}
              </button>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
        <div className="naya-card p-3.5 flex items-center justify-between">
          <span className="text-xs text-violet-200/60">{t('callCost')} · {t('perMinute')}</span>
          <Coin value={perMin} className="text-amber-200 text-sm" />
        </div>
        <div className="naya-card p-3.5 flex items-center justify-between">
          <span className="text-xs text-violet-200/60">{t('callCost')} ~</span>
          <Coin value={estCost} className="text-amber-200 text-sm" />
        </div>
      </div>

      {call.type === 'video' && progress !== 'connected' ? (
        <div className="mt-3 rounded-2xl border border-amber-400/25 bg-amber-400/5 p-3.5 flex gap-2.5">
          <Info size={15} className="text-amber-300 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-amber-100/70">
            {progress === 'failed' ? t('rtcRelayNeeded') : t('rtcWaitingNote')}
          </p>
        </div>
      ) : null}
      {connLost ? (
        <div className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rose-400 naya-pulse shrink-0" />
          <p className="text-[11px] text-rose-200 flex-1">{t('connLost')}</p>
        </div>
      ) : null}
      {mediaError ? (
        <div className="mt-2 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 flex items-center gap-2">
          <span className="text-[11px] text-amber-100/80 flex-1">
            {mediaError === 'restoring' ? t('mediaRestoring') : t('cameraDenied')}
          </span>
          <button
            onClick={() => { setMediaError(''); setRestart((n) => n + 1) }}
            className="rounded-lg naya-soft px-2.5 py-1 text-[11px] font-bold text-violet-100"
          >
            {t('connRetry')}
          </button>
        </div>
      ) : null}

      <GiftEffect burst={burst} />

      <GiftPicker
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        toUserId={otherId}
        toName={otherName}
        onSent={sendGift}
      />
    </div>
  )
}
