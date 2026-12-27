import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { AvatarArt } from './AvatarArt'
import ImageViewer from './ImageViewer'
import { getAvatar } from '../hooks/avatars'

export const LOGO_URL = 'https://api.whacka.app/storage/v1/object/public/app-images/platform/chat/image/3f9b2b41-0933-4de3-b60e-089af08d3cdd/98c038ab-ebb6-43f3-be94-9f824f625a46.png'
export const ICON_URL = 'https://api.whacka.app/storage/v1/object/public/app-images/platform/chat/image/3f9b2b41-0933-4de3-b60e-089af08d3cdd/84e2b405-fdb2-44bd-adf6-ef7207f83ddd.png'

export function Logo({ size = 40, className = '' }) {
  return (
    <img
      src={ICON_URL}
      alt="NAYA"
      width={size}
      height={size}
      className={`rounded-[22%] object-cover shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

export function BrandLockup({ height = 150 }) {
  return (
    <img
      src={LOGO_URL}
      alt="NAYA"
      className="object-contain select-none pointer-events-none"
      style={{ height, width: 'auto' }}
    />
  )
}

const AV_GRADIENTS = [
  'from-violet-500 to-fuchsia-500',
  'from-fuchsia-500 to-rose-400',
  'from-indigo-500 to-violet-400',
  'from-rose-400 to-amber-300',
  'from-sky-500 to-violet-500',
]

/**
 * Profile picture. A library avatar is stored as "av:<id>" and painted as vector art;
 * an uploaded photo is a plain URL. Tapping the picture opens it full screen
 * (set zoomable={false} where the picture is purely decorative).
 */
export function Avatar({ src, name, size = 48, ring = false, zoomable = true }) {
  const idx = (String(name || 'a').charCodeAt(0) || 0) % AV_GRADIENTS.length
  const initial = (name || '?').trim().charAt(0).toUpperCase()
  const raw = typeof src === 'string' ? src : ''
  const isArt = raw.startsWith('av:')
  const art = isArt ? getAvatar(raw) : null
  const showImg = !!raw && !isArt
  // load state is tracked per URL, so a live photo change never leaves the old image stuck
  const [status, setStatus] = useState({ src: raw, state: 'idle' })
  const current = status.src === raw ? status.state : 'idle'
  const loaded = current === 'loaded'
  const failed = current === 'failed'
  const [open, setOpen] = useState(false)

  const frame = (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden bg-gradient-to-br ${AV_GRADIENTS[idx]} ${ring ? 'ring-2 ring-violet-400/60' : ''}`}
      style={{ width: size, height: size }}
    >
      {art ? (
        <AvatarArt id={art.id} size={size} />
      ) : showImg && !failed ? (
        <>
          <img
            src={raw}
            alt={name || ''}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setStatus({ src: raw, state: 'loaded' })}
            onError={() => setStatus({ src: raw, state: 'failed' })}
            className="w-full h-full object-cover"
            style={{ opacity: loaded ? 1 : 0, transition: 'opacity 200ms ease' }}
          />
          {!loaded ? (
            <span
              className="absolute inset-0 grid place-items-center font-display font-bold text-white/70"
              style={{ fontSize: size * 0.42 }}
            >
              {initial}
            </span>
          ) : null}
        </>
      ) : (
        <span
          className="absolute inset-0 grid place-items-center font-display font-bold text-white"
          style={{ fontSize: size * 0.42 }}
        >
          {initial}
        </span>
      )}
    </div>
  )

  const viewable = zoomable && (art || showImg)
  if (!viewable) return frame

  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-label={name || 'photo'}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          // a broken photo still opens (the viewer falls back to the initial) — only skip a missing one
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setOpen(true)
          }
        }}
        className="shrink-0 rounded-full cursor-zoom-in inline-block focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
      >
        {frame}
      </span>
      <ImageViewer open={open} onClose={() => setOpen(false)} src={raw} name={name} />
    </>
  )
}

export function Btn({ children, variant = 'primary', className = '', loading, ...rest }) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition disabled:opacity-50 disabled:pointer-events-none min-h-[44px] px-5 text-sm'
  const styles = {
    primary: 'naya-btn text-white',
    soft: 'naya-soft text-violet-100 hover:bg-violet-500/20',
    ghost: 'text-violet-200/80 hover:text-white hover:bg-white/5',
    danger: 'bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25',
    gold: 'bg-gradient-to-r from-amber-300 to-amber-500 text-[#1a1206] shadow-[0_10px_30px_-14px_rgba(245,190,80,0.9)]',
  }
  return (
    <button className={`${base} ${styles[variant] || styles.primary} ${className}`} {...rest}>
      {loading ? <Spinner size={16} /> : null}
      {children}
    </button>
  )
}

export function Card({ children, className = '', hover = false }) {
  return (
    <div className={`naya-card p-4 md:p-5 ${hover ? 'transition hover:border-violet-400/40 hover:-translate-y-0.5' : ''} ${className}`}>
      {children}
    </div>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label ? <span className="block text-xs font-semibold text-violet-200/70 mb-1.5">{label}</span> : null}
      {children}
      {hint ? <span className="block text-[11px] text-violet-200/40 mt-1">{hint}</span> : null}
    </label>
  )
}

export const inputCls =
  'w-full rounded-2xl bg-[#120d22] border border-violet-500/20 px-4 py-3 text-sm text-white placeholder:text-violet-200/30 outline-none focus:border-violet-400/60 focus:ring-2 focus:ring-violet-500/20 min-h-[46px]'

export function Input(props) {
  return <input {...props} className={`${inputCls} ${props.className || ''}`} />
}

export function Textarea(props) {
  return <textarea {...props} className={`${inputCls} resize-none ${props.className || ''}`} />
}

export function Select({ children, ...props }) {
  return (
    <select {...props} className={`${inputCls} appearance-none ${props.className || ''}`}>
      {children}
    </select>
  )
}

export function Spinner({ size = 22, className = '' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-300 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

export function Loading({ label }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-violet-200/50 text-sm">
      <Spinner size={26} />
      {label ? <span>{label}</span> : null}
    </div>
  )
}

export function Empty({ icon: Icon, title, sub, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-3 py-14 px-6">
      {Icon ? (
        <div className="w-14 h-14 rounded-2xl naya-soft grid place-items-center">
          <Icon size={24} className="text-violet-300" />
        </div>
      ) : null}
      <p className="font-display font-semibold text-white/90">{title}</p>
      {sub ? <p className="text-sm text-violet-200/50 max-w-sm">{sub}</p> : null}
      {action}
    </div>
  )
}

export function Badge({ children, tone = 'violet' }) {
  const tones = {
    violet: 'bg-violet-500/15 text-violet-200 border-violet-400/25',
    gold: 'bg-amber-400/15 text-amber-200 border-amber-300/30',
    green: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-400/25',
    slate: 'bg-white/5 text-violet-200/60 border-white/10',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function Coin({ value, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${className}`}>
      <span className="inline-grid place-items-center w-5 h-5 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 text-[10px] font-black text-[#3a2606]">C</span>
      {Number(value || 0).toLocaleString('en-US')}
    </span>
  )
}

export function Modal({ open, onClose, children, title, wide = false }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const host = document.getElementById('app-shell') || document.body

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${wide ? 'md:max-w-2xl' : 'md:max-w-md'} naya-card rounded-b-none md:rounded-3xl rounded-t-3xl p-5 overflow-y-auto`}
        style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 1.5rem)' }}
      >
        {title ? (
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-display font-bold text-lg text-white">{title}</h3>
            <button onClick={onClose} className="w-9 h-9 rounded-xl naya-soft grid place-items-center text-violet-200">
              <X size={16} />
            </button>
          </div>
        ) : null}
        {children}
      </div>
    </div>,
    host,
  )
}

export function Toast({ message }) {
  if (!message) return null
  const host = document.getElementById('app-shell') || document.body
  return createPortal(
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-[60] px-4 w-full max-w-sm">
      <div className="rounded-2xl bg-[#1b1430] border border-violet-400/30 px-4 py-3 text-sm text-white text-center shadow-2xl">
        {message}
      </div>
    </div>,
    host,
  )
}
