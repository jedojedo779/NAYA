import React, { useId } from 'react'
import { getAvatar } from '../hooks/avatars'

const INK = '#2a1f3d'
const MOUTH = '#a8435c'

function hairBack(style, color) {
  switch (style) {
    case 'longStraight':
      return (
        <>
          <ellipse cx="50" cy="50" rx="25" ry="29" fill={color} />
          <rect x="25" y="46" width="12" height="36" rx="6" fill={color} />
          <rect x="63" y="46" width="12" height="36" rx="6" fill={color} />
        </>
      )
    case 'wavy':
      return (
        <>
          <ellipse cx="50" cy="49" rx="26" ry="28" fill={color} />
          <path d="M26 44 C20 58 21 72 27 82 C34 84 36 77 32 66 Z" fill={color} />
          <path d="M74 44 C80 58 79 72 73 82 C66 84 64 77 68 66 Z" fill={color} />
        </>
      )
    case 'bob':
      return (
        <>
          <ellipse cx="50" cy="47" rx="24" ry="26" fill={color} />
          <rect x="26" y="42" width="12" height="24" rx="6" fill={color} />
          <rect x="62" y="42" width="12" height="24" rx="6" fill={color} />
        </>
      )
    case 'bun':
      return (
        <>
          <ellipse cx="50" cy="45" rx="23" ry="24" fill={color} />
          <circle cx="50" cy="15" r="8.5" fill={color} />
        </>
      )
    case 'ponytail':
      return (
        <>
          <ellipse cx="50" cy="45" rx="23" ry="24" fill={color} />
          <path d="M29 40 C20 46 17 59 22 68 C27 70 31 65 30 56 Z" fill={color} />
        </>
      )
    case 'curly':
      return (
        <>
          {[[34, 32], [44, 26], [56, 26], [66, 32], [29, 43], [71, 43]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="8.5" fill={color} />
          ))}
        </>
      )
    case 'afro':
      return <circle cx="50" cy="42" r="27" fill={color} />
    case 'hijab':
      return (
        <path
          d="M50 16 C26 16 20 34 21 52 C22 70 28 82 33 92 C38 95 43 92 44 87 C37 75 34 62 34 50 C34 38 41 32 50 32 C59 32 66 38 66 50 C66 62 63 75 56 87 C57 92 62 95 67 92 C72 82 78 70 79 52 C80 34 74 16 50 16 Z"
          fill={color}
        />
      )
    default:
      return null
  }
}

function hairFront(style, color) {
  switch (style) {
    case 'longStraight':
      return <path d="M31 42 C31 24 39 20 50 20 C61 20 69 24 69 42 C64 33 58 30 50 30 C42 30 36 33 31 42 Z" fill={color} />
    case 'wavy':
      return <path d="M30 44 C29 25 38 19 51 19 C64 19 70 27 69 44 C65 33 59 30 50 31 C41 32 34 35 30 44 Z" fill={color} />
    case 'bob':
      return <path d="M31 44 C31 24 39 20 50 20 C61 20 69 24 69 44 C69 35 61 33 50 33 C39 33 31 35 31 44 Z" fill={color} />
    case 'bun':
      return <path d="M32 42 C32 24 40 21 50 21 C60 21 68 24 68 42 C62 33 56 31 50 31 C44 31 38 33 32 42 Z" fill={color} />
    case 'ponytail':
      return (
        <>
          <path d="M31 42 C31 24 39 20 50 20 C61 20 69 24 69 42 C64 33 57 30 48 31 C39 32 34 35 31 42 Z" fill={color} />
          <circle cx="29" cy="38" r="3.6" fill={color} />
        </>
      )
    case 'pixie':
      return <path d="M32 43 C30 25 38 19 50 19 C62 19 70 25 68 43 C66 33 60 31 50 31 C42 31 34 34 32 43 Z" fill={color} />
    case 'shortCrop':
      return <path d="M31 42 C31 25 40 20 50 20 C61 20 69 25 69 42 C67 33 63 30 55 29 C48 28 38 30 31 42 Z" fill={color} />
    case 'buzz':
      return <path d="M32 42 C32 27 40 22 50 22 C60 22 68 27 68 42 C64 33 58 31 50 31 C42 31 36 33 32 42 Z" fill={color} />
    case 'curly':
      return (
        <>
          {[[38, 30], [50, 25], [62, 30], [31, 39], [69, 39]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="7" fill={color} />
          ))}
        </>
      )
    case 'afro':
      return <path d="M23 42 C23 26 35 20 50 20 C65 20 77 26 77 42 C70 32 60 30 50 30 C40 30 30 32 23 42 Z" fill={color} />
    case 'hijab':
      return (
        <>
          <path d="M31 44 C31 24 39 19 50 19 C61 19 69 24 69 44 C67 34 62 31 50 31 C38 31 33 34 31 44 Z" fill={color} />
          <path d="M31 38 C26 50 27 62 31 71 L37 71 C33 60 32 49 34 40 Z" fill={color} />
          <path d="M69 38 C74 50 73 62 69 71 L63 71 C67 60 68 49 66 40 Z" fill={color} />
        </>
      )
    case 'bald':
      return <path d="M41 26 C45 23 55 23 59 26 C55 25 45 25 41 26 Z" fill="#ffffff" opacity="0.25" />
    default:
      return null
  }
}

function outfitShape(kind, color, skin) {
  const base = <path d="M12 100 C14 80 30 71 50 71 C70 71 86 80 88 100 Z" fill={color} />
  let detail = null
  if (kind === 'shirt') {
    detail = (
      <>
        <path d="M42 72 L50 82 L58 72 L54 70 L50 76 L46 70 Z" fill="#ffffff" opacity="0.9" />
        <rect x="49" y="82" width="2" height="18" fill="#000" opacity="0.12" />
      </>
    )
  } else if (kind === 'blouse') {
    detail = <path d="M43 71 L50 86 L57 71 Z" fill={skin} opacity="0.95" />
  } else if (kind === 'hoodie') {
    detail = (
      <>
        <path d="M37 74 C40 66 60 66 63 74 C58 71 42 71 37 74 Z" fill="#fff" opacity="0.16" />
        <rect x="45" y="80" width="1.8" height="12" rx="0.9" fill="#fff" opacity="0.5" />
        <rect x="53" y="80" width="1.8" height="12" rx="0.9" fill="#fff" opacity="0.5" />
      </>
    )
  } else if (kind === 'thobe' || kind === 'abaya') {
    detail = (
      <>
        <path d="M44 72 L50 80 L56 72" stroke="#000" strokeWidth="1.2" fill="none" opacity="0.18" />
        <rect x="49.2" y="80" width="1.6" height="20" fill="#fff" opacity="0.35" />
      </>
    )
  } else if (kind === 'sweater') {
    detail = <path d="M40 73 Q50 79 60 73" stroke="#000" strokeWidth="2" fill="none" opacity="0.16" />
  } else {
    detail = <path d="M41 73 Q50 80 59 73" stroke="#000" strokeWidth="2" fill="none" opacity="0.14" />
  }
  return <>{base}{detail}</>
}

export function AvatarArt({ id, size = 48, rounded = 'full', className = '' }) {
  const raw = useId()
  const uid = raw.replace(/[^a-zA-Z0-9]/g, '')
  const a = getAvatar(id)
  if (!a) return null

  const kid = !!a.kid
  const aged = !!a.aged
  const headRx = kid ? 20 : 18.5
  const headRy = kid ? 22.5 : 21.5
  const headCy = 45
  const eyeR = kid ? 3.2 : 2.6
  const eyeCy = kid ? 48 : 47
  const shoulderY = kid ? 78 : 71
  const hairTransform = kid ? 'translate(50 45) scale(1.05) translate(-50 -45)' : undefined

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`${rounded === 'full' ? 'rounded-full' : 'rounded-2xl'} ${className}`}
      role="img"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="24%" r="86%">
          <stop offset="0%" stopColor={a.bg[0]} />
          <stop offset="100%" stopColor={a.bg[1]} />
        </radialGradient>
      </defs>

      <rect width="100" height="100" fill={`url(#bg${uid})`} />
      <circle cx="50" cy="46" r="34" fill="#ffffff" opacity="0.09" />

      <g transform={hairTransform}>{hairBack(a.hair, a.hairColor)}</g>

      <rect x="45.5" y="58" width="9" height={shoulderY - 56} rx="4" fill={a.skin} />
      <rect x="45.5" y="58" width="9" height={shoulderY - 56} rx="4" fill="#000" opacity="0.08" />

      <g transform={`translate(0 ${shoulderY - 71})`}>{outfitShape(a.outfit, a.outfitColor, a.skin)}</g>

      {a.hair === 'hijab' ? null : (
        <>
          <ellipse cx="30.6" cy="49" rx="3.4" ry="4.6" fill={a.skin} />
          <ellipse cx="69.4" cy="49" rx="3.4" ry="4.6" fill={a.skin} />
        </>
      )}
      <ellipse cx="50" cy={headCy} rx={headRx} ry={headRy} fill={a.skin} />

      {a.aged ? (
        <g stroke="#000" strokeOpacity="0.12" strokeWidth="1" fill="none" strokeLinecap="round">
          <path d="M38 57 Q40 59.5 42 57" />
          <path d="M58 57 Q60 59.5 62 57" />
          <path d="M37 51 l-2.4 -1.2" />
          <path d="M63 51 l2.4 -1.2" />
        </g>
      ) : null}

      {a.beard ? (
        <path
          d="M33 47 C33 67 41 73 50 73 C59 73 67 67 67 47 C63 60 58 63 50 63 C42 63 37 60 33 47 Z"
          fill={a.hairColor}
          opacity="0.92"
        />
      ) : null}

      <g transform={hairTransform}>{hairFront(a.hair, a.hairColor)}</g>

      <g fill={INK}>
        <ellipse cx="43" cy={eyeCy} rx={eyeR} ry={eyeR + 0.3} />
        <ellipse cx="57" cy={eyeCy} rx={eyeR} ry={eyeR + 0.3} />
      </g>
      <g fill="#ffffff" opacity="0.85">
        <circle cx={43 + eyeR * 0.35} cy={eyeCy - eyeR * 0.35} r={eyeR * 0.32} />
        <circle cx={57 + eyeR * 0.35} cy={eyeCy - eyeR * 0.35} r={eyeR * 0.32} />
      </g>

      <g fill={a.hairColor} opacity="0.7">
        <rect x="38.6" y="41" width="8.8" height="1.9" rx="0.95" />
        <rect x="52.6" y="41" width="8.8" height="1.9" rx="0.95" />
      </g>

      <path d="M50 49.5 L50 55 Q50 57 52.2 57" stroke="#000" strokeOpacity="0.2" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M45.5 60 Q50 64.5 54.5 60" stroke={MOUTH} strokeWidth="2.1" fill="none" strokeLinecap="round" />

      {kid ? (
        <g fill="#f08a9a" opacity="0.32">
          <ellipse cx="36" cy="55" rx="4.2" ry="2.6" />
          <ellipse cx="64" cy="55" rx="4.2" ry="2.6" />
        </g>
      ) : null}

      {a.glasses ? (
        <g stroke="#efe9fb" strokeWidth="1.7" fill="none" opacity="0.95">
          <rect x="36" y="42.4" width="13" height="10" rx="4.2" />
          <rect x="51" y="42.4" width="13" height="10" rx="4.2" />
          <path d="M49 47 h2" />
          <path d="M36 46 h-3.4" />
          <path d="M64 46 h3.4" />
        </g>
      ) : null}
    </svg>
  )
}

export default AvatarArt
