import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Phone, PhoneOff, Video } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { auth } from '../lib/auth'
import { C } from '../hooks/data'
import { acceptCall, declineCall, isStaleRinging } from '../hooks/calls'
import { Avatar, Spinner } from './ui'

/**
 * The ringing call follows you around the app.
 *
 * A video call is the point of this app, and a request used to be visible only on
 * the calls screen — someone reading a conversation never saw it ring. This banner
 * is mounted once in the shell and reads the same call rows, so every screen shows
 * it. It only mirrors state: accepting and declining go through the same guarded
 * transitions as the calls screen (one winner, nothing charged twice).
 */
export default function IncomingCallBanner() {
  const { t } = useLang()
  const navigate = useNavigate()
  const me = auth.getCurrentUser()
  const { data: rows } = useLiveShared(C.calls, { limit: 60, order: '-createdAt' })
  const [busy, setBusy] = useState('')
  const [dismissed, setDismissed] = useState('')

  const call = useMemo(() => {
    const list = (rows || []).filter((c) => c && c.calleeId === me?.id && c.status === 'ringing' && !isStaleRinging(c))
    return list.find((c) => c.id !== dismissed) || null
  }, [rows, me?.id, dismissed])

  // a dismissal is only for the call it was about — a new request rings again
  useEffect(() => { if (call && dismissed && dismissed !== call.id) setDismissed('') }, [call, dismissed])

  if (!call || !me) return null

  const accept = async () => {
    setBusy('accept')
    try {
      await acceptCall(call)
      navigate('/calls')
    } catch {
      setDismissed(call.id)
    } finally { setBusy('') }
  }

  const decline = async () => {
    setBusy('decline')
    setDismissed(call.id)
    try { await declineCall(call) } catch { /* already answered or cancelled */ }
    finally { setBusy('') }
  }

  const host = typeof document !== 'undefined' ? document.getElementById('app-shell') : null
  if (!host) return null

  return createPortal(
    <div className="fixed inset-x-0 top-0 z-[60] px-3 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pointer-events-none">
      <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-emerald-400/40 bg-[#0c1a16]/95 backdrop-blur-xl px-3.5 py-3 shadow-2xl naya-rise">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <Avatar src={call.callerAvatar} name={call.callerName} size={44} ring />
            <span className="absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-[#0c1a16] grid place-items-center naya-pulse">
              <Video size={9} className="text-white" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-300">{t('incomingCall')}</p>
            <p className="text-sm font-bold text-white truncate">{call.callerName || t('user')}</p>
            <p className="text-[10px] text-emerald-100/50">
              {t('videoCall')} · {call.rate} {t('coins')}/{t('minuteShort')}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={accept}
              disabled={!!busy}
              aria-label={t('accept')}
              className="w-11 h-11 rounded-full bg-emerald-500 grid place-items-center text-white disabled:opacity-60"
            >
              {busy === 'accept' ? <Spinner size={15} /> : <Phone size={17} />}
            </button>
            <button
              onClick={decline}
              disabled={!!busy}
              aria-label={t('decline')}
              className="w-11 h-11 rounded-full bg-rose-500/90 grid place-items-center text-white disabled:opacity-60"
            >
              {busy === 'decline' ? <Spinner size={15} /> : <PhoneOff size={17} />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    host,
  )
}
