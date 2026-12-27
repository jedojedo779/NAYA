// NAYA avatar library — original vector illustrations (no real people).
// Every avatar is drawn at runtime from these parameters, so it is crisp at any
// size, tiny to load on mobile, and always inside the NAYA palette.

const S = {
  s1: '#f8ddc9',
  s2: '#f0c6a6',
  s3: '#e0a97e',
  s4: '#c98a5e',
  s5: '#a96a44',
  s6: '#7c4a2b',
}

const H = {
  black: '#231610',
  dark: '#3d2417',
  brown: '#5b3520',
  auburn: '#8a4f24',
  honey: '#c98f4a',
  blonde: '#dfb872',
  silver: '#b9b9c6',
  white: '#e2e2ea',
}

const BG = {
  violet: ['#c084fc', '#6d28d9'],
  fuchsia: ['#f0abfc', '#a21caf'],
  rose: ['#fda4af', '#be123c'],
  indigo: ['#a5b4fc', '#4338ca'],
  amber: ['#fcd34d', '#b45309'],
  teal: ['#5eead4', '#0f766e'],
  plum: ['#f9a8d4', '#5b21b6'],
  sky: ['#93c5fd', '#1d4ed8'],
  emerald: ['#86efac', '#047857'],
}

function mk(id, cat, bg, skin, hair, hairColor, outfit, outfitColor, extra) {
  return { id, cat, bg: BG[bg], skin: S[skin], hair, hairColor, outfit, outfitColor, ...(extra || {}) }
}

export const AVATARS = [
  // ── نساء / Women ───────────────────────────────────────────
  mk('women-01', 'women', 'violet', 's3', 'hijab', '#8b5cf6', 'abaya', '#2b2140'),
  mk('women-02', 'women', 'rose', 's1', 'longStraight', '#c98f4a', 'blouse', '#be123c'),
  mk('women-03', 'women', 'indigo', 's5', 'wavy', '#3d2417', 'tee', '#b45309'),
  mk('women-04', 'women', 'fuchsia', 's2', 'bun', '#231610', 'shirt', '#6d28d9'),
  mk('women-05', 'women', 'plum', 's4', 'bob', '#8a4f24', 'sweater', '#047857'),
  mk('women-06', 'women', 'amber', 's6', 'curly', '#231610', 'tee', '#f8fafc'),
  mk('women-07', 'women', 'teal', 's1', 'ponytail', '#dfb872', 'hoodie', '#1d4ed8'),
  mk('women-08', 'women', 'sky', 's3', 'pixie', '#5b3520', 'blouse', '#2b2140'),
  mk('women-09', 'women', 'violet', 's5', 'hijab', '#f472b6', 'blouse', '#f8fafc'),
  mk('women-10', 'women', 'rose', 's2', 'longStraight', '#231610', 'hoodie', '#f472b6'),
  mk('women-11', 'women', 'emerald', 's4', 'afro', '#231610', 'tee', '#be123c'),
  mk('women-12', 'women', 'indigo', 's1', 'bob', '#b9b9c6', 'shirt', '#1e293b', { glasses: true }),
  mk('women-13', 'women', 'sky', 's2', 'wavy', '#c98f4a', 'sweater', '#a21caf'),
  mk('women-14', 'women', 'fuchsia', 's6', 'hijab', '#4338ca', 'abaya', '#1e293b'),

  // ── رجال / Men ─────────────────────────────────────────────
  mk('men-01', 'men', 'indigo', 's3', 'shortCrop', '#231610', 'shirt', '#1e293b'),
  mk('men-02', 'men', 'sky', 's5', 'buzz', '#231610', 'tee', '#b45309'),
  mk('men-03', 'men', 'violet', 's2', 'shortCrop', '#3d2417', 'hoodie', '#6d28d9', { beard: true }),
  mk('men-04', 'men', 'amber', 's6', 'curly', '#231610', 'tee', '#047857', { beard: true }),
  mk('men-05', 'men', 'teal', 's4', 'shortCrop', '#3d2417', 'thobe', '#f8fafc'),
  mk('men-06', 'men', 'rose', 's1', 'buzz', '#c98f4a', 'shirt', '#1d4ed8'),
  mk('men-07', 'men', 'plum', 's3', 'wavy', '#8a4f24', 'sweater', '#2b2140', { glasses: true }),
  mk('men-08', 'men', 'fuchsia', 's5', 'shortCrop', '#231610', 'shirt', '#be123c', { beard: true }),
  mk('men-09', 'men', 'emerald', 's2', 'bald', '#231610', 'tee', '#f8fafc', { beard: true }),
  mk('men-10', 'men', 'indigo', 's4', 'shortCrop', '#231610', 'hoodie', '#f472b6'),
  mk('men-11', 'men', 'sky', 's6', 'afro', '#231610', 'shirt', '#b45309', { glasses: true }),
  mk('men-12', 'men', 'violet', 's1', 'wavy', '#dfb872', 'tee', '#6d28d9'),
  mk('men-13', 'men', 'plum', 's3', 'shortCrop', '#5b3520', 'thobe', '#e2e8f0'),
  mk('men-14', 'men', 'teal', 's4', 'curly', '#3d2417', 'sweater', '#0f766e'),

  // ── أطفال / Kids ───────────────────────────────────────────
  mk('kids-01', 'kids', 'amber', 's1', 'curly', '#c98f4a', 'tee', '#f472b6', { kid: true }),
  mk('kids-02', 'kids', 'sky', 's3', 'shortCrop', '#231610', 'tee', '#1d4ed8', { kid: true }),
  mk('kids-03', 'kids', 'rose', 's2', 'bob', '#231610', 'tee', '#b45309', { kid: true }),
  mk('kids-04', 'kids', 'teal', 's4', 'curly', '#231610', 'hoodie', '#047857', { kid: true }),
  mk('kids-05', 'kids', 'violet', 's1', 'bun', '#c98f4a', 'tee', '#8b5cf6', { kid: true }),
  mk('kids-06', 'kids', 'emerald', 's5', 'shortCrop', '#3d2417', 'shirt', '#f8fafc', { kid: true }),
  mk('kids-07', 'kids', 'plum', 's3', 'pixie', '#8a4f24', 'tee', '#be123c', { kid: true }),
  mk('kids-08', 'kids', 'indigo', 's2', 'wavy', '#dfb872', 'tee', '#6d28d9', { kid: true }),

  // ── كبار السن / Seniors ────────────────────────────────────
  mk('elders-01', 'elders', 'violet', 's3', 'shortCrop', '#b9b9c6', 'shirt', '#2b2140', { glasses: true, aged: true }),
  mk('elders-02', 'elders', 'rose', 's2', 'bun', '#e2e2ea', 'blouse', '#6d28d9', { aged: true }),
  mk('elders-03', 'elders', 'indigo', 's5', 'shortCrop', '#b9b9c6', 'thobe', '#f8fafc', { beard: true, aged: true }),
  mk('elders-04', 'elders', 'teal', 's1', 'bob', '#e2e2ea', 'sweater', '#047857', { glasses: true, aged: true }),
  mk('elders-05', 'elders', 'amber', 's4', 'shortCrop', '#b9b9c6', 'tee', '#b45309', { aged: true }),
  mk('elders-06', 'elders', 'plum', 's6', 'hijab', '#b9b9c6', 'abaya', '#2b2140', { aged: true }),
  mk('elders-07', 'elders', 'sky', 's2', 'bun', '#b9b9c6', 'blouse', '#be123c', { glasses: true, aged: true }),
  mk('elders-08', 'elders', 'emerald', 's4', 'bald', '#b9b9c6', 'shirt', '#1e293b', {
    beard: true, glasses: true, aged: true,
  }),
]

export const AVATAR_CATEGORIES = [
  { key: 'women', labelKey: 'avatarCatWomen' },
  { key: 'men', labelKey: 'avatarCatMen' },
  { key: 'kids', labelKey: 'avatarCatKids' },
  { key: 'elders', labelKey: 'avatarCatElders' },
]

const INDEX = AVATARS.reduce((acc, a) => { acc[a.id] = a; return acc }, {})

export function getAvatar(id) {
  if (!id) return null
  return INDEX[String(id).replace(/^av:/, '')] || null
}

export function avatarsIn(cat) {
  return AVATARS.filter((a) => a.cat === cat)
}

/** Normalizes whatever is stored on a profile into a library avatar id (or ''). */
export function avatarIdFrom(value) {
  if (!value) return ''
  const raw = String(value)
  if (raw.startsWith('av:')) return INDEX[raw.slice(3)] ? raw.slice(3) : ''
  return INDEX[raw] ? raw : ''
}
