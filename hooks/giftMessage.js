// A gift sent inside a chat is stored as one ordinary text message carrying a
// small, self-describing payload — so the conversation keeps it forever, both
// sides render it as a gift card, and the preview line is still readable.
const PREFIX = 'naya-gift:'

export function encodeGiftMessage(gift) {
  const payload = {
    id: gift?.id || gift?.giftId || '',
    icon: gift?.icon || '🎁',
    image: gift?.image || '',
    nameAr: gift?.nameAr || '',
    nameEn: gift?.nameEn || '',
    price: Number(gift?.price) || 0,
  }
  return PREFIX + JSON.stringify(payload)
}

export function parseGiftMessage(text) {
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) return null
  try {
    const g = JSON.parse(text.slice(PREFIX.length))
    if (!g || (!g.icon && !g.image)) return null
    return g
  } catch {
    return null
  }
}

export function giftLabel(gift, lang) {
  if (!gift) return ''
  return lang === 'ar' ? (gift.nameAr || gift.nameEn || '') : (gift.nameEn || gift.nameAr || '')
}

// The bubble body of one message, whether the stored content is an object
// ({ text, image }) or a plain string plus metadata.
export function messageBody(m) {
  const c = m?.content
  const meta = m?.metadata || {}
  if (c && typeof c === 'object') {
    return { text: c.text || '', image: c.image || c.imageUrl || meta.imageUrl || '' }
  }
  if (typeof c === 'string') {
    return { text: c, image: meta.imageUrl || '' }
  }
  return { text: '', image: meta.imageUrl || '' }
}
