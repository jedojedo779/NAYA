import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, RefreshCw, ZoomIn } from 'lucide-react'
import { storage } from '../lib/storage'
import { auth } from '../lib/auth'
import { useLang } from '../hooks/i18n'
import { Btn } from './ui'

const ACCEPTED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const ACCEPT_ATTR = 'image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
const MAX_RAW = 20 * 1024 * 1024 // raw pick limit before optimisation
const OUT = 640 // square output — sharp on retina, tiny on the wire

/**
 * Pick a photo from the device (phone gallery or desktop file dialog),
 * crop it inside a circular frame, then upload the optimised square.
 * `onDone(url)` receives the stored public URL.
 */
export default function AvatarUploader({ onDone, onCancel }) {
  const { t } = useLang()
  const [img, setImg] = useState(null) // { el, w, h }
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [stage, setStage] = useState(260)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const stageRef = useRef(null)
  const inputRef = useRef(null)
  const dragRef = useRef(null)
  const urlRef = useRef('')

  const release = () => {
    if (urlRef.current) {
      try { URL.revokeObjectURL(urlRef.current) } catch { /* noop */ }
      urlRef.current = ''
    }
  }
  useEffect(() => release, [])

  // measure the circular stage so the crop math matches what is on screen
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => setStage(el.clientWidth || 260)
    measure()
    let ro = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure)
      ro.observe(el)
    } else {
      window.addEventListener('resize', measure)
    }
    return () => {
      if (ro) ro.disconnect()
      else window.removeEventListener('resize', measure)
    }
  }, [img])

  const geo = useMemo(() => {
    if (!img || !stage) return null
    const base = stage / Math.min(img.w, img.h) // cover fit
    const dw = img.w * base * zoom
    const dh = img.h * base * zoom
    return { dw, dh, maxX: Math.max(0, (dw - stage) / 2), maxY: Math.max(0, (dh - stage) / 2) }
  }, [img, stage, zoom])

  const off = geo
    ? {
        x: Math.max(-geo.maxX, Math.min(geo.maxX, offset.x)),
        y: Math.max(-geo.maxY, Math.min(geo.maxY, offset.y)),
      }
    : { x: 0, y: 0 }

  const pickFile = () => {
    setError('')
    inputRef.current?.click()
  }

  const onFile = (e) => {
    const file = e.target.files?.[0]
    try { e.target.value = '' } catch { /* noop */ }
    if (!file) return
    setError('')

    const type = String(file.type || '').toLowerCase()
    const byName = /\.(jpe?g|png|webp)$/i.test(file.name || '')
    if (!ACCEPTED.includes(type) && !byName) {
      setError(t('avatarErrType'))
      return
    }
    if (file.size > MAX_RAW) {
      setError(t('avatarErrTooLarge'))
      return
    }

    release()
    const url = URL.createObjectURL(file)
    urlRef.current = url
    const el = new Image()
    el.onload = () => {
      if (!el.naturalWidth || !el.naturalHeight) {
        setError(t('avatarErrType'))
        return
      }
      setImg({ el, w: el.naturalWidth, h: el.naturalHeight })
      setZoom(1)
      setOffset({ x: 0, y: 0 })
    }
    el.onerror = () => {
      release()
      setError(t('avatarErrType'))
    }
    el.src = url
  }

  const onPointerDown = (e) => {
    if (!img || !geo) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* noop */ }
    dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: off.x, oy: off.y }
  }

  const onPointerMove = (e) => {
    const d = dragRef.current
    if (!d || d.id !== e.pointerId || !geo) return
    const nx = d.ox + (e.clientX - d.sx)
    const ny = d.oy + (e.clientY - d.sy)
    setOffset({
      x: Math.max(-geo.maxX, Math.min(geo.maxX, nx)),
      y: Math.max(-geo.maxY, Math.min(geo.maxY, ny)),
    })
  }

  const endDrag = () => { dragRef.current = null }

  const confirm = async () => {
    if (!img || !geo) return
    setBusy(true)
    setError('')
    try {
      const canvas = document.createElement('canvas')
      canvas.width = OUT
      canvas.height = OUT
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#140f24'
      ctx.fillRect(0, 0, OUT, OUT)

      const sf = OUT / stage
      const dw = geo.dw * sf
      const dh = geo.dh * sf
      const dx = (OUT - dw) / 2 + off.x * sf
      const dy = (OUT - dh) / 2 + off.y * sf
      ctx.drawImage(img.el, dx, dy, dw, dh)

      const blob = await new Promise((res, rej) => {
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('CANVAS_TOBLOB'))), 'image/jpeg', 0.9)
      })

      const uid = auth.getCurrentUser()?.id || 'guest'
      const name = `avatar-${uid}-${Date.now()}.jpg`
      const file = new File([blob], name, { type: 'image/jpeg' })
      const up = await storage.upload(file, name)
      release()
      onDone?.(up.url)
    } catch (e) {
      const code = e?.code || ''
      if (code === 'PAYLOAD_TOO_LARGE') setError(t('avatarErrTooLarge'))
      else setError(t('avatarErrUpload'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={onFile}
      />

      {!img ? (
        <button
          type="button"
          onClick={pickFile}
          className="w-full rounded-2xl border-2 border-dashed border-violet-400/30 naya-soft px-4 py-10 flex flex-col items-center gap-2 min-h-[190px] justify-center hover:border-violet-400/60 transition"
        >
          <ImagePlus size={28} className="text-violet-300" />
          <span className="text-sm font-semibold text-white">{t('avatarUploadBtn')}</span>
          <span className="text-[11px] text-violet-200/45" dir="ltr">JPG · PNG · WEBP</span>
        </button>
      ) : (
        <>
          <p className="text-[11px] text-violet-200/50 text-center">{t('avatarCropHint')}</p>
          <div
            ref={stageRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="relative w-full max-w-[280px] mx-auto aspect-square rounded-full overflow-hidden bg-[#0d0918] ring-2 ring-violet-400/50 touch-none select-none cursor-grab active:cursor-grabbing"
          >
            {geo ? (
              <img
                src={img.el.src}
                alt=""
                draggable={false}
                className="absolute max-w-none pointer-events-none"
                style={{
                  width: geo.dw,
                  height: geo.dh,
                  left: (stage - geo.dw) / 2 + off.x,
                  top: (stage - geo.dh) / 2 + off.y,
                }}
              />
            ) : null}
            <span className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/20" />
          </div>

          <div className="flex items-center gap-3 px-1">
            <ZoomIn size={15} className="text-violet-300 shrink-0" />
            <input
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label={t('avatarZoom')}
              className="flex-1 accent-violet-500 h-1.5"
            />
            <button
              type="button"
              onClick={pickFile}
              className="shrink-0 rounded-xl border border-violet-500/25 px-2.5 py-2 text-[11px] font-semibold text-violet-200/80 inline-flex items-center gap-1 min-h-[34px]"
            >
              <RefreshCw size={11} /> {t('avatarChangePhoto')}
            </button>
          </div>
        </>
      )}

      {error ? (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">{error}</p>
      ) : null}

      <div className="flex gap-2 pt-1">
        <Btn variant="soft" className="flex-1" onClick={() => { release(); onCancel?.() }} disabled={busy}>
          {t('cancel')}
        </Btn>
        <Btn className="flex-1" onClick={confirm} loading={busy} disabled={!img || busy}>
          {t('avatarConfirm')}
        </Btn>
      </div>
    </div>
  )
}
