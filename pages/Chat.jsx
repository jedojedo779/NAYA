import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Send, Video, Gift } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { messaging } from '../lib/messaging'
import { storage } from '../lib/storage'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { C, fmtTime, loadSettings, blockedIds } from '../hooks/data'
import { encodeGiftMessage, parseGiftMessage, giftLabel, messageBody } from '../hooks/giftMessage'
import GiftPicker from '../components/GiftPicker'
import GiftEffect from '../components/GiftEffect'
import { useOnlineIds, useTyping } from '../hooks/presence'
import { markRead, usePeerReadAt } from '../hooks/reads'
import { startCall } from '../hooks/calls'
import { Avatar, Spinner, Toast, Coin } from '../components/ui'

export default function Chat({ profile }) {
  const { channelId } = useParams()
  const navigate = useNavigate()
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [other, setOther] = useState(null)
  const [toast, setToast] = useState('')
  const [startingCall, setStartingCall] = useState(false)
  const [settings, setSettings] = useState(null)
  const [service, setService] = useState(null)
  // the other person's own privacy setting: they may have switched messaging off
  const [canMessage, setCanMessage] = useState(true)
  // a block is mutual silence: neither side's messages reach the other
  const [blocked, setBlocked] = useState(false)
  const [giftOpen, setGiftOpen] = useState(false)
  const [burst, setBurst] = useState(null)
  const endRef = useRef(null)
  const typingTimer = useRef(null)
  const onlineIds = useOnlineIds(profile)
  const { typing, setTyping } = useTyping(channelId, profile)
  const peerReadAt = usePeerReadAt(channelId, other?.id)
  const online = !!other?.id && onlineIds.has(other.id)

  // opening the conversation (or receiving a message while it is open) marks it read.
  // The write is throttled and never touches a message row.
  useEffect(() => {
    if (!channelId || !me?.id || !other?.id) return
    markRead(channelId, me.id, other.id).catch(() => {})
  }, [channelId, me?.id, other?.id, messages.length])

  useEffect(() => () => { if (typingTimer.current) clearTimeout(typingTimer.current) }, [])

  const onType = (value) => {
    setText(value)
    setTyping(true)
    if (typingTimer.current) clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => setTyping(false), 2500)
  }

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const list = await messaging.getMessages(channelId)
        if (!alive) return
        setMessages(list || [])
        const chs = await messaging.getChannels()
        const ch = (chs || []).find((c) => c.id === channelId)
        if (ch?.otherUser && alive) setOther(ch.otherUser)
      } finally { if (alive) setLoading(false) }
    }
    load()
    loadSettings().then(setSettings).catch(() => {})
    const sub = messaging.onMessage(channelId, (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
      // a gift arriving in the open conversation plays the same burst as the call
      const incoming = parseGiftMessage(messageBody(msg)?.text)
      if (incoming) {
        setBurst({
          at: Date.now(),
          icon: incoming.icon,
          image: incoming.image,
          name: giftLabel(incoming, lang),
        })
      }
    })
    return () => { alive = false; try { sub && sub.unsubscribe() } catch { /* noop */ } }
  }, [channelId])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    let alive = true
    if (!other?.id) { setService(null); return }
    Promise.all([
      db.getShared(C.hostProfiles, other.id).catch(() => null),
      db.getShared(C.hostStatus, other.id).catch(() => null),
      db.getShared(C.profiles, other.id).catch(() => null),
    ]).then(([svc, st, person]) => {
      if (!alive) return
      setService(svc ? { ...svc, available: !svc.suspended && (st ? !!st.available : !!svc.available) } : null)
      // an unreadable profile is treated as open — this notice must never lock a
      // conversation because of a network blip
      setCanMessage(!person || person.allowMessages !== false)
    })
    return () => { alive = false }
  }, [other?.id])

  useEffect(() => {
    let alive = true
    if (!other?.id) { setBlocked(false); return undefined }
    blockedIds()
      .then((ids) => { if (alive) setBlocked((ids || []).includes(other.id)) })
      .catch(() => { /* unknown → never silently lock the conversation */ })
    return () => { alive = false }
  }, [other?.id])
  const send = async (payload) => {
    // last gate before the write: the recipient closed messaging, or either side
    // blocked the other — nothing leaves the device in that case
    if (!canMessage) { setToast(t('messagesOffShort')); return }
    if (blocked) { setToast(t('blockedNotice')); return }
    setSending(true)
    try {
      await messaging.send(channelId, payload)
    } catch {
      setToast(t('error'))
    } finally { setSending(false) }
  }

  const onSend = async () => {
    const body = text.trim()
    if (!body) return
    setText('')
    setTyping(false)
    await send({ text: body })
  }

  const onImage = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const up = await storage.upload(file, { private: false })
      await send({ image: up.url })
    } catch {
      setToast(t('error'))
    } finally { setUploading(false) }
  }

  const placeCall = async (type) => {
    if (!other?.id || startingCall) return
    if (!service || other.allowCalls === false) return setToast(t('callNotEligible'))
    if (!service.available) return setToast(t('notAvailableForCalls'))
    if (settings?.callsEnabled === false || settings?.callsMaintenance === true) return setToast(t('callsPaused'))
    if (blocked) return setToast(t('blockedNotice'))
    setStartingCall(true)
    try {
      await startCall({
        caller: { ...me, displayName: profile?.displayName, avatarUrl: profile?.avatarUrl },
        callee: other,
      })
      setToast(t('callRequestSent'))
      navigate('/calls')
    } catch (error) {
      if (error?.code === 'INSUFFICIENT') setToast(t('insufficientCoins'))
      else if (error?.code === 'NOT_AVAILABLE') setToast(t('notAvailableForCalls'))
      else if (error?.code === 'NOT_HOST') setToast(t('callNotEligible'))
      else setToast(t('error'))
    } finally {
      setStartingCall(false)
    }
  }

  const name = other?.displayName || t('conversation')
  // "seen" shows only under my own newest message, once the other side has read past it
  const lastMine = [...messages].reverse().find((m) => m.senderId === me?.id)
  const seenMine = !!lastMine && !!peerReadAt &&
    new Date(peerReadAt).getTime() >= new Date(lastMine.createdAt).getTime()

  return (
    <div className="flex flex-col h-[calc(100dvh-9rem)] md:h-[calc(100dvh-9.5rem)] -my-5 md:-my-5">
      <div className="shrink-0 flex items-center gap-3 py-3 border-b border-violet-500/10">
        <button onClick={() => navigate('/messages')} className="w-10 h-10 rounded-xl naya-soft grid place-items-center text-violet-200">
          <ArrowLeft size={17} className={lang === 'ar' ? 'rotate-180' : ''} />
        </button>
        <button onClick={() => other?.id && navigate(`/u/${other.id}`)} className="flex items-center gap-3 flex-1 min-w-0 text-start">
          <Avatar src={other?.avatarUrl} name={name} size={40} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{name}</p>
            <p className={`text-[11px] ${typing ? 'text-violet-200' : online ? 'text-emerald-300' : 'text-violet-300/50'}`}>
              {typing ? t('typingLabel') : online ? t('onlineNow') : t('conversation')}
            </p>
          </div>
        </button>
        {settings?.giftsInChat !== false ? (
          <button
            onClick={() => setGiftOpen(true)}
            className="w-10 h-10 rounded-xl naya-soft grid place-items-center text-amber-200 hover:bg-amber-400/15"
            aria-label={t('sendGift')}
            title={t('sendGift')}
          >
            <Gift size={17} />
          </button>
        ) : null}
        {service?.available && settings?.callsEnabled !== false && settings?.callsMaintenance !== true ? (
          <button
            onClick={() => placeCall('video')}
            disabled={startingCall}
            className="w-10 h-10 rounded-xl naya-soft grid place-items-center text-violet-200 hover:bg-violet-500/20 disabled:opacity-50"
            aria-label={t('videoCall')}
            title={t('videoCall')}
          >
            <Video size={16} />
          </button>
        ) : null}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-4 space-y-2.5">
        {loading ? <div className="grid place-items-center py-10"><Spinner size={22} /></div> : null}
        {!loading && messages.length === 0 ? (
          <p className="text-center text-xs text-violet-200/40 py-10">{t('noMessagesSub')}</p>
        ) : null}
        {messages.map((m) => {
          const mine = m.senderId === me?.id
          const body = messageBody(m)
          const gift = parseGiftMessage(body.text)
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 ${mine ? 'naya-btn text-white rounded-ee-md' : 'bg-[#171028] border border-violet-500/15 text-violet-50 rounded-es-md'}`}>
                {body.image && !gift ? <img src={body.image} alt="" className="rounded-xl max-h-64 object-cover" /> : null}
                {gift ? (
                  <div className="flex items-center gap-2.5 min-w-[150px] naya-rise">
                    {gift.image ? (
                      <img src={gift.image} alt="" className="w-11 h-11 object-contain rounded-xl" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="text-3xl leading-none">{gift.icon}</span>
                    )}
                    <div className="min-w-0">
                      <p className={`text-[10px] font-bold uppercase tracking-wide ${mine ? 'text-white/70' : 'text-amber-200/80'}`}>{t('giftMessage')}</p>
                      <p className="text-sm font-bold truncate">{giftLabel(gift, lang)}</p>
                      <p className={`text-[10px] ${mine ? 'text-white/70' : 'text-violet-300/50'}`}>
                        <Coin value={gift.price} />
                      </p>
                    </div>
                  </div>
                ) : null}
                {body.text && !gift ? <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{body.text}</p> : null}
                <p className={`text-[10px] mt-1 ${mine ? 'text-white/60' : 'text-violet-300/40'}`}>{fmtTime(m.createdAt, lang)}</p>
              </div>
            </div>
          )
        })}
        {seenMine ? (
          <p className="text-end text-[10px] text-violet-300/45 pe-1">{t('seenLabel')}</p>
        ) : null}
        <div ref={endRef} />
      </div>

      <div className="shrink-0 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.4rem)]">
        {!canMessage ? (
          <p className="mb-2 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
            {t('messagesOffNotice')}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
          <label className="w-11 h-11 rounded-xl naya-soft grid place-items-center text-violet-200 shrink-0 cursor-pointer">
            {uploading ? <Spinner size={15} /> : <ImagePlus size={18} />}
            <input type="file" accept="image/*" className="hidden" disabled={!canMessage} onChange={onImage} />
          </label>
          <textarea
            value={text}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend() } }}
            rows={1}
            disabled={!canMessage}
            placeholder={canMessage ? t('typeMessage') : t('messagesOffShort')}
            className="flex-1 rounded-2xl bg-[#120d22] border border-violet-500/20 px-4 py-3 text-sm text-white placeholder:text-violet-200/30 outline-none focus:border-violet-400/60 resize-none max-h-32"
          />
          <button
            onClick={onSend}
            disabled={sending || !text.trim() || !canMessage}
            className="w-11 h-11 rounded-xl naya-btn grid place-items-center text-white shrink-0 disabled:opacity-40"
          >
            {sending ? <Spinner size={15} /> : <Send size={17} className={lang === 'ar' ? 'rotate-180' : ''} />}
          </button>
        </div>
      </div>
      <GiftPicker
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        toUserId={other?.id}
        toName={other?.displayName}
        onSent={async (gift) => {
          if (!gift) return
          setBurst({
            at: Date.now(),
            icon: gift.icon,
            image: gift.image,
            name: lang === 'ar' ? (gift.nameAr || gift.nameEn) : (gift.nameEn || gift.nameAr),
          })
          await send({ text: encodeGiftMessage(gift) })
        }}
      />
      <GiftEffect burst={burst} />
      <Toast message={toast} />
    </div>
  )
}
