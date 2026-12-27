import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client.js'

export const GROUP = 'key:naya'

export const C = {
  profiles: 'profiles',
  wallets: 'wallets',
  ledger: 'ledger',
  calls: 'calls',
  hostApps: 'host_applications',
  hostProfiles: 'host_profiles',
  // Availability is a column on host_profiles in NAYA; the old standalone host_status
  // collection belonged to the retired Whacka data service.
  hostStatus: 'host_profiles',
  packages: 'coin_packages',
  payments: 'payments',
  gifts: 'gifts',
  giftTx: 'gift_transactions',
  // the public side of a gift: what the recipient's profile shows to visitors.
  // Carries NO sender identity and NO price — the transaction record stays private.
  giftWall: 'gift_wall',
  withdrawals: 'withdrawal_requests',
  notifications: 'notifications',
  reports: 'reports',
  blocks: 'blocks',
  settings: 'platform_settings',
  audit: 'admin_audit_logs',
  // coin top-up rails the owner turns on / off, and support threads from users
  paymentMethods: 'payment_methods',
  giftCategories: 'gift_categories',
  support: 'support_tickets',
  // suspension state lives in its own collection: the admin (the app owner) creates
  // the row, so the row-level write policy alone grants the change — no rule on the
  // profile row is involved, which is what made disabling a user refuse before.
  profileFlags: 'profile_flags',
  // read positions for conversations: unread dots and the "seen" mark.
  // Carries no message content — only a channel id, a reader id and a timestamp.
  chatReads: 'chat_reads',
  // assistant admins: one row per person, carrying the switches the owner granted.
  // Readable by the owner only — the roster is not public and never holds secrets.
  adminTeam: 'admin_team',
}

export const DEFAULT_SETTINGS = {
  platformNameAr: 'نايا',
  platformNameEn: 'NAYA',
  coinPrice: 0.05,
  // what a coin package price is quoted in, and the top-up window the owner allows
  currency: 'EGP',
  currencySymbol: 'ج.م',
  coinPriceLocal: 0.25,
  minTopup: 50,
  maxTopup: 5000,
  giftCategoriesOn: false,
  hostShare: 60,
  platformShare: 40,
  audioRate: 20,
  videoRate: 40,
  minWithdrawal: 20,
  registrationOpen: true,
  allowCalls: true,
  // coins → money conversion for approved calls accounts (set by the owner)
  payoutRate: 0.02,
  minConvertCoins: 500,
  maxConvertCoins: 20000,
  // ── the settings centre: every switch below is read by the app, not decoration ──
  // general
  appDescAr: '',
  appDescEn: '',
  defaultLang: 'ar',
  timezone: 'Africa/Cairo',
  supportEmail: '',
  privacyUrl: '',
  termsUrl: '',
  // accounts
  requireEmailVerify: false,
  minPasswordLen: 8,
  allowEmailChange: true,
  sessionDays: 30,
  // users
  minAge: 18,
  requireAvatar: false,
  nameChangeDays: 0,
  allowBlocking: true,
  // privacy defaults applied to a new profile
  defaultShowOnline: true,
  defaultAllowMessages: true,
  defaultAllowCalls: true,
  defaultShowGifts: true,
  guestsSeeProfiles: true,
  // chat
  chatEnabled: true,
  readReceiptsOn: true,
  typingIndicators: true,
  maxMsgLen: 2000,
  // video calls
  callsEnabled: true,
  callsMaintenance: false,
  ringTimeoutSec: 90,
  minCallMinutes: 1,
  maxCallMinutes: 60,
  videoQuality: 'medium',
  // gifts
  giftsInCall: true,
  giftsInChat: true,
  giftsInProfile: true,
  giftWallPublic: true,
  // notifications
  notifyCallsOn: true,
  notifyGiftsOn: true,
  notifyMessagesOn: true,
  notifyPaymentsOn: true,
  // maintenance banner text shown on the home screen
  maintenanceNoteAr: '',
  maintenanceNoteEn: '',
  // ── kill switches for the operations the platform cannot guard server-side ──
  // Off blocks that operation in the app entirely and leaves every existing
  // record and balance untouched.
  finGiftSpend: true,
  finTopupApprove: true,
  finWithdrawApprove: true,
}

export const DEFAULT_PACKAGES = [
  { id: 'p100', coins: 100, price: 5, bonus: 0, order: 1 },
  { id: 'p300', coins: 300, price: 14, bonus: 20, order: 2 },
  { id: 'p600', coins: 600, price: 27, bonus: 60, order: 3 },
  { id: 'p1500', coins: 1500, price: 65, bonus: 200, order: 4 },
]

// The rails a top-up request can be sent through. The owner edits these from the
// dashboard (name, account, instructions, visibility) — nothing is hardcoded in a
// screen, so changing a bank account never needs a rebuild.
export const DEFAULT_PAYMENT_METHODS = [
  { id: 'pm-vodafone', nameAr: 'فودافون كاش', nameEn: 'Vodafone Cash', account: '', holder: '', logo: '', detailAr: 'أرسل المبلغ إلى رقم المحفظة ثم أدخل رقم العملية.', detailEn: 'Send the amount to the wallet number, then enter the transaction id.', order: 1, hidden: false },
  { id: 'pm-instapay', nameAr: 'إنستاباي', nameEn: 'InstaPay', account: '', holder: '', logo: '', detailAr: 'حوّل المبلغ على حساب إنستاباي ثم أدخل رقم العملية.', detailEn: 'Transfer to the InstaPay account, then enter the transaction id.', order: 2, hidden: false },
  { id: 'pm-bank', nameAr: 'تحويل بنكي', nameEn: 'Bank transfer', account: '', holder: '', logo: '', detailAr: 'حوّل المبلغ ثم أدخل رقم عملية التحويل.', detailEn: 'Transfer the amount, then enter the transfer reference.', order: 3, hidden: false },
  { id: 'pm-wallet', nameAr: 'محفظة إلكترونية', nameEn: 'E-wallet', account: '', holder: '', logo: '', detailAr: 'أرسل المبلغ إلى رقم المحفظة ثم أدخل رقم العملية.', detailEn: 'Send the amount to the wallet number, then enter the transaction id.', order: 4, hidden: false },
]

// Names the owner picks from when adding a rail — picking one fills both languages,
// and every value is still editable afterwards.
export const PAYMENT_METHOD_PRESETS = [
  { key: 'vodafone', nameAr: 'فودافون كاش', nameEn: 'Vodafone Cash' },
  { key: 'instapay', nameAr: 'إنستاباي', nameEn: 'InstaPay' },
  { key: 'etisalat', nameAr: 'اتصالات كاش', nameEn: 'Etisalat Cash' },
  { key: 'orange', nameAr: 'أورنج كاش', nameEn: 'Orange Cash' },
  { key: 'bank', nameAr: 'تحويل بنكي', nameEn: 'Bank transfer' },
  { key: 'we', nameAr: 'وي باي', nameEn: 'WE Pay' },
  { key: 'other', nameAr: 'أخرى', nameEn: 'Other' },
]

export const DEFAULT_GIFT_CATEGORIES = [
  { id: 'gc-love', nameAr: 'رومانسي', nameEn: 'Romantic', order: 1, hidden: false },
  { id: 'gc-luxury', nameAr: 'فخامة', nameEn: 'Luxury', order: 2, hidden: false },
  { id: 'gc-fun', nameAr: 'مرح', nameEn: 'Fun', order: 3, hidden: false },
]

export const DEFAULT_GIFTS = [
  { id: 'g-rose', icon: '🌹', nameAr: 'وردة', nameEn: 'Rose', price: 10, hidden: false, order: 1 },
  { id: 'g-heart', icon: '💖', nameAr: 'قلب', nameEn: 'Heart', price: 25, hidden: false, order: 2 },
  { id: 'g-crown', icon: '👑', nameAr: 'تاج', nameEn: 'Crown', price: 100, hidden: false, order: 3 },
  { id: 'g-diamond', icon: '💎', nameAr: 'ألماسة', nameEn: 'Diamond', price: 250, hidden: false, order: 4 },
  { id: 'g-rocket', icon: '🚀', nameAr: 'صاروخ', nameEn: 'Rocket', price: 500, hidden: false, order: 5 },
  { id: 'g-castle', icon: '🏰', nameAr: 'قلعة', nameEn: 'Castle', price: 1000, hidden: false, order: 6 },
]

export const COUNTRIES = [
  'السعودية', 'الإمارات', 'مصر', 'الكويت', 'قطر', 'البحرين', 'عمان', 'الأردن',
  'العراق', 'المغرب', 'الجزائر', 'تونس', 'ليبيا', 'السودان', 'اليمن', 'سوريا',
  'لبنان', 'فلسطين', 'موريتانيا', 'الصومال', 'جيبوتي', 'جزر القمر',
]

export async function loadSettings() {
  try {
    if (supabase) {
      const { data, error } = await supabase.rpc('naya_get_public_settings')
      if (error) throw error
      return { ...DEFAULT_SETTINGS, ...(data || {}) }
    }
    return { ...DEFAULT_SETTINGS }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function saveSettings(patch, actor) {
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const { error } = await supabase.rpc('naya_admin_update_settings', { p_patch: patch || {} })
  if (error) throw error
}

export async function logAudit(action, details, actor) {
  try {
    if (!supabase) return
    const { error } = await supabase.rpc('naya_admin_log_audit', {
      p_action: String(action || 'admin.action').slice(0, 80),
      p_details: details && typeof details === 'object' ? details : {},
    })
    if (error) throw error
  } catch (error) {
    // Audit failure must never undo the already completed business operation.
    console.warn('[NAYA audit] could not write admin audit event:', error?.message || error)
  }
}

// ── Profiles ────────────────────────────────────────────────
export function broadcastProfileChange() {
  try { window.dispatchEvent(new CustomEvent('naya:profile-changed')) } catch { /* noop */ }
}

export async function setAvatar(avatarValue) {
  const u = auth.getCurrentUser()
  if (!u) throw new Error('AUTH_REQUIRED')
  const value = avatarValue || ''
  const avatarId = value.startsWith('av:') ? value.slice(3) : ''
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const { error } = await supabase.rpc('naya_update_my_profile', { p_patch: { avatarUrl: value, avatarId } })
  if (error) throw error
  broadcastProfileChange()
  return value
}

export async function getMyProfile() {
  const u = auth.getCurrentUser()
  if (!u) return null
  return db.getShared(C.profiles, u.id)
}

export async function saveProfile(data) {
  const u = auth.getCurrentUser()
  if (!u) throw new Error('AUTH_REQUIRED')
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const patch = {
    displayName: data.displayName,
    username: (data.username || '').toLowerCase().replace(/\s+/g, ''),
    bio: data.bio || '', country: data.country || '', age: Number(data.age) || null,
    avatarUrl: data.avatarUrl || '', avatarId: data.avatarId || (String(data.avatarUrl || '').startsWith('av:') ? String(data.avatarUrl).slice(3) : ''),
    showOnline: data.showOnline !== false, allowCalls: data.allowCalls !== false,
    allowMessages: data.allowMessages !== false, showGifts: data.showGifts !== false,
  }
  const { data: row, error } = await supabase.rpc('naya_update_my_profile', { p_patch: patch })
  if (error) throw error
  broadcastProfileChange()
  return row
}

export async function usernameAvailable(username) {
  const target = (username || '').toLowerCase().replace(/\s+/g, '')
  if (!target) return false
  const rows = await db.selectShared(C.profiles, { username: target }, { limit: 2 })
  const me = auth.getCurrentUser()
  return rows.every((r) => r.id === me?.id)
}

// ── Wallet ──────────────────────────────────────────────────
export async function getWallet(userId) {
  if (!userId) return { balance: 0, earnings: 0 }
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const { data, error } = await supabase.rpc('naya_get_wallet')
  if (error) throw error
  return { balance: Number(data?.balance || 0), earnings: Number(data?.earnings || 0) }
}

export async function ensureWallet(userId) {
  if (!userId || userId !== auth.getCurrentUser()?.id) throw new Error('WALLET_OWNER_ONLY')
  return getWallet(userId)
}

export async function ledgerAdd() { throw Object.assign(new Error('LEDGER_WRITES_REQUIRE_SERVER_RPC'), { code: 'NAYA_FINANCIAL_RPC_REQUIRED' }) }
export async function addBalance() { throw Object.assign(new Error('TOPUP_CREDIT_REQUIRES_VERIFIED_ADMIN_RPC'), { code: 'NAYA_FINANCIAL_RPC_REQUIRED' }) }
export async function addEarnings() { throw Object.assign(new Error('EARNINGS_REQUIRE_SERVER_SETTLEMENT'), { code: 'NAYA_FINANCIAL_RPC_REQUIRED' }) }
export async function spendBalance() { throw Object.assign(new Error('SPENDING_REQUIRES_SERVER_RPC'), { code: 'NAYA_FINANCIAL_RPC_REQUIRED' }) }

// ── Coin top-up requests (reviewed by the owner before any coin lands) ──
// The display currency the owner set, so no price is ever hardcoded in a screen.
export function money(amount, settings) {
  const s = settings || DEFAULT_SETTINGS
  const n = Number(amount || 0)
  const body = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${body} ${s.currencySymbol || s.currency || ''}`.trim()
}

export async function loadPaymentMethods() {
  try {
    const rows = await db.selectShared(C.paymentMethods, {}, { limit: 30 })
    const list = (rows || []).filter((m) => !m.hidden)
    return list.length ? list.sort((a, b) => (a.order || 0) - (b.order || 0)) : DEFAULT_PAYMENT_METHODS
  } catch {
    return DEFAULT_PAYMENT_METHODS
  }
}

function submitKey() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  } catch { /* fall through */ }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

// One submission → exactly one pending request. The row id comes from the
// submission key, so a double tap or a retry after a slow network finds the row
// already there and creates nothing new (no second receipt for one transfer).
export async function requestTopup({ pkg, method, reference, idempotencyKey }) {
  const u = auth.getCurrentUser()
  if (!u) throw new Error('AUTH_REQUIRED')
  if (!supabase) throw new Error('NAYA Supabase is not configured.')
  const key = String(idempotencyKey || submitKey())
  const { data, error } = await supabase.rpc('naya_submit_topup', {
    p_package_id: String(pkg?.id || ''),
    p_method: method || 'manual',
    p_reference: (reference || '').trim(),
    p_op_key: key,
    p_sender_name: String(arguments[0]?.senderName || '').trim(),
    p_receipt_path: String(arguments[0]?.receiptPath || ''),
  })
  if (error) {
    const raw=String(error.message||'')
    const code=['DUPLICATE_REFERENCE','PACKAGE_NOT_AVAILABLE','BAD_IDEMPOTENCY_KEY'].find(x=>raw.includes(x))
    const e=new Error(code||raw||'TOPUP_REQUEST_FAILED'); e.code=code||'TOPUP_REQUEST_FAILED'; throw e
  }
  return data || null
}

// ── Support threads (user writes, the owner answers) ────────
export async function sendSupportMessage({ subject, body, userName }) {
  const u = auth.getCurrentUser()
  if (!u) throw new Error('AUTH_REQUIRED')
  const row = await db.insertShared(C.support, {
    userId: u.id,
    userName: userName || '',
    subject: (subject || '').slice(0, 120),
    body: (body || '').slice(0, 2000),
    status: 'open',
    reply: '',
  })
  return row
}

// ── Notifications ───────────────────────────────────────────
export async function notify(userId, { type, titleAr, titleEn, bodyAr, bodyEn, link }) {
  if (!userId || !supabase) return
  const { error } = await supabase.rpc('naya_notify_user', {
    p_user: userId, p_type: type || 'info', p_title_ar: titleAr || '', p_title_en: titleEn || titleAr || '',
    p_body_ar: bodyAr || '', p_body_en: bodyEn || bodyAr || '', p_link: link || '',
  })
  if (error) throw error
}

export async function markNotificationRead(id) {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('naya_mark_notification_read', { p_id: id })
  if (error) throw error
  return !!data
}

export async function markAllNotificationsRead(ids) {
  const list = (ids || []).filter(Boolean)
  if (!list.length || !supabase) return 0
  const { data, error } = await supabase.rpc('naya_mark_all_notifications_read', { p_ids: list })
  if (error) throw error
  return Number(data || 0)
}

// ── Blocks ──────────────────────────────────────────────────
export async function blockUser(targetId) {
  const me = auth.getCurrentUser()
  if (!me) return
  await db.insertShared(C.blocks, { ownerId: me.id, targetId }, `${me.id}:${targetId}`)
}

export async function unblockUser(targetId) {
  const me = auth.getCurrentUser()
  if (!me) return
  try { await db.deleteShared(C.blocks, `${me.id}:${targetId}`) } catch { /* already gone */ }
}

export async function blockedIds() {
  const me = auth.getCurrentUser()
  if (!me) return []
  const rows = await db.selectShared(C.blocks, { ownerId: me.id }, { limit: 200 })
  return rows.map((r) => r.targetId)
}

// ── Formatting ──────────────────────────────────────────────
export function fmtDate(iso, lang) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
    })
  } catch { return iso }
}

export function fmtTime(iso, lang) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
      hour: '2-digit', minute: '2-digit',
    })
  } catch { return '' }
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}
