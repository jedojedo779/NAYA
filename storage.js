/** NAYA file storage — Supabase Storage. */
import { supabase } from './supabase-client.js'

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
const PUBLIC_BUCKET = 'naya-media'
const PRIVATE_BUCKET = 'naya-private-media'

function safeName(name) {
  const clean = String(name || 'file.bin').split(/[\\/]/).pop().normalize('NFKC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '').slice(-120)
  return clean || 'file.bin'
}
async function currentUserId() {
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('سجّل الدخول أولاً لرفع الملفات.')
  return data.user.id
}

export const storage = {
  async upload(blob, filename = 'file.bin', options = {}) {
    if (filename && typeof filename === 'object') { options = filename; filename = blob?.name || 'file.bin' }
    if (!(blob instanceof Blob)) throw new TypeError('storage.upload expects a File or Blob.')
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('الحد الأقصى لحجم الملف 25 ميجابايت.')
    const uid = await currentUserId()
    const bucket = options?.private ? PRIVATE_BUCKET : PUBLIC_BUCKET
    const path = `${uid}/${crypto.randomUUID()}-${safeName(filename)}`
    const { data, error } = await supabase.storage.from(bucket).upload(path, blob, {
      contentType: blob.type || 'application/octet-stream',
      cacheControl: '3600',
      upsert: false,
    })
    if (error) throw error
    if (options?.private) {
      const signed = await supabase.storage.from(bucket).createSignedUrl(data.path, 60 * 60)
      if (signed.error) throw signed.error
      return { url: signed.data.signedUrl, path: data.path, bucket, private: true, expiresIn: 3600 }
    }
    const pub = supabase.storage.from(bucket).getPublicUrl(data.path)
    return { url: pub.data.publicUrl, path: data.path, bucket, private: false }
  },

  async fromUrl(source, options = {}) {
    const spec = source && typeof source === 'object' ? source : null
    if (spec) throw new Error('Remote action-based uploads are not supported yet in NAYA. Download the file in the browser first, then call storage.upload().')
    const url = String(source || '')
    let parsed
    try { parsed = new URL(url) } catch { throw new Error('رابط الملف غير صالح.') }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('يسمح بروابط HTTP وHTTPS فقط.')
    const response = await fetch(parsed.href)
    if (!response.ok) throw new Error(`تعذر تحميل الملف من الرابط (${response.status}).`)
    const blob = await response.blob()
    const filename = options.filename || decodeURIComponent(parsed.pathname.split('/').pop() || 'download.bin')
    return this.upload(blob, filename, options)
  },

  async createSignedUrl(path, options = {}) {
    const uid = await currentUserId()
    if (!String(path || '').startsWith(`${uid}/`)) throw new Error('غير مسموح بفتح هذا الملف.')
    const expiresIn = Math.max(60, Math.min(Number(options.expiresIn) || 3600, 86400))
    const { data, error } = await supabase.storage.from(PRIVATE_BUCKET).createSignedUrl(path, expiresIn)
    if (error) throw error
    return { url: data.signedUrl, expiresIn }
  },
}
