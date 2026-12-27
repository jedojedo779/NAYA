import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * A gift landing on screen — the same burst inside a video call and inside a
 * conversation. Purely visual: it never writes anything and it never holds the
 * send/deduct path (that already finished before this is shown).
 *
 * props.burst = { at, icon, image, name, from } | null
 */
export default function GiftEffect({ burst, duration = 2600 }) {
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    if (!burst) { setHidden(true); return }
    setHidden(false)
    const id = setTimeout(() => setHidden(true), duration)
    return () => clearTimeout(id)
  }, [burst?.at, burst, duration])

  // deterministic sparkle scatter per burst, so a re-render doesn't reshuffle them
  const sparks = useMemo(() => {
    const seed = Number(burst?.at || 0) || 1
    const rnd = (n) => {
      const x = Math.sin(seed * (n + 1.7)) * 10000
      return x - Math.floor(x)
    }
    return Array.from({ length: 16 }, (_, i) => ({
      left: 8 + rnd(i * 3 + 1) * 84,
      delay: Math.round(rnd(i * 3 + 2) * 620),
      size: 10 + Math.round(rnd(i * 3 + 3) * 16),
      char: i % 3 === 0 ? '✦' : i % 3 === 1 ? '✧' : '•',
    }))
  }, [burst?.at])

  if (!burst || hidden) return null

  const art = burst.image
    ? <img src={burst.image} alt="" className="w-24 h-24 object-contain mx-auto" referrerPolicy="no-referrer" />
    : <div className="text-7xl leading-none">{burst.icon || '🎁'}</div>

  const node = (
    <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden="true">
      {/* sparks rising from the bottom of the screen */}
      {sparks.map((s, i) => (
        <span
          key={i}
          className="naya-spark absolute text-amber-200"
          style={{ left: `${s.left}%`, bottom: '18%', fontSize: s.size, animationDelay: `${s.delay}ms` }}
        >
          {s.char}
        </span>
      ))}

      <div className="absolute inset-0 grid place-items-center px-6">
        <div className="naya-gift-pop text-center">
          <div className="relative inline-block">
            <div className="naya-gift-halo absolute -inset-10 rounded-full" />
            <div className="relative">{art}</div>
          </div>
          {burst.name ? (
            <p className="mt-3 font-display text-lg font-extrabold text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
              {burst.name}
            </p>
          ) : null}
          {burst.from ? (
            <p className="mt-0.5 text-xs font-semibold text-amber-200/90 drop-shadow">{burst.from}</p>
          ) : null}
        </div>
      </div>
    </div>
  )

  const host = typeof document !== 'undefined' && document.getElementById('app-shell')
  return host ? createPortal(node, host) : node
}
