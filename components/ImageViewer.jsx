import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { AvatarArt } from './AvatarArt'
import { getAvatar } from '../hooks/avatars'
import { useLang } from '../hooks/i18n'

/**
 * Full-screen profile picture viewer.
 * Closes on the X button, a tap outside the image, Escape, or the phone's back button.
 */
export default function ImageViewer({ open, onClose, src, name }) {
  const { t } = useLang()
  const pushedRef = useRef(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => { setFailed(false) }, [src, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    // let the phone's back button close the viewer instead of leaving the screen
    try {
      window.history.pushState({ nayaImageViewer: Date.now() }, '')
      pushedRef.current = true
    } catch { pushedRef.current = false }
    const onPop = () => {
      pushedRef.current = false
      onClose?.()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', onPop)
      if (pushedRef.current) {
        pushedRef.current = false
        try { window.history.back() } catch { /* noop */ }
      }
    }
  }, [open, onClose])

  if (!open) return null

  const raw = typeof src === 'string' ? src : ''
  const isArt = raw.startsWith('av:')
  const art = isArt ? getAvatar(raw) : null
  const host = document.getElementById('app-shell') || document.body

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-sm flex items-center justify-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={name || t('viewPhoto')}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClose?.() }}
        className="absolute top-4 end-4 z-10 w-11 h-11 rounded-full bg-white/10 border border-white/20 grid place-items-center text-white hover:bg-white/20 transition"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
        aria-label={t('close')}
      >
        <X size={20} />
      </button>

      <div
        className="relative flex items-center justify-center p-4"
        style={{ maxWidth: '96vw', maxHeight: 'calc(var(--visual-height, 100dvh) - 2rem)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {art ? (
          <AvatarArt
            id={art.id}
            size={720}
            rounded="2xl"
            className="w-[min(88vw,88vh)] h-auto shadow-2xl ring-1 ring-white/15"
          />
        ) : failed ? (
          <div
            className="w-[min(78vw,78vh)] aspect-square rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 grid place-items-center shadow-2xl ring-1 ring-white/15"
          >
            <span className="font-display font-black text-white/90 text-[22vw] leading-none">
              {(name || '?').trim().charAt(0).toUpperCase()}
            </span>
          </div>
        ) : (
          <img
            src={raw}
            alt={name || ''}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="block max-w-[92vw] max-h-[82vh] w-auto h-auto object-contain rounded-2xl shadow-2xl"
            style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 2rem)' }}
          />
        )}
        {name ? (
          <p className="absolute -bottom-9 inset-x-0 text-center text-sm font-semibold text-white/85 truncate px-4">
            {name}
          </p>
        ) : null}
      </div>
    </div>,
    host,
  )
}
