import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client.js'
import {
  C, loadSettings, logAudit,
} from './data'

// ── Who may turn coins into money (server-held, not a UI choice) ──
// Eligibility is a ROLE the account holds in this group. Only the app owner (or a
// member with the 'manage' power) can grant or take a role away, so an ordinary
// account can never make itself eligible — and the data server asks the role itself
// when a conversion request is created, whatever the app sends.
function fail(code, message) {
  const e = new Error(message || code)
  e.code = code
  return e
}

// Server-held truth: does this account hold the conversion role right now?
export async function isApprovedHost(userId) {
  if (!userId) return false
  try {
    const row = await db.getShared(C.hostProfiles, userId)
    return !!row && !!row.approvedAt && !row.suspended
  } catch { return false }
}

// The approved mark, used for what a screen shows (the calls profile record).
// A disabled account is never shown the conversion form — and the role is taken
// away when an account is disabled, so the data server refuses it too.
export async function accountType(userId) {
  if (!userId) return 'user'
  try {
    const row = await db.getShared(C.hostProfiles, userId).catch(() => null)
    return row && row.approvedAt && !row.suspended ? 'host' : 'user'
  } catch { return 'user' }
}

export async function hostState(userId) {
  if (!userId) return { approved:false, suspended:false, available:false, row:null }
  const row = await db.getShared(C.hostProfiles, userId).catch(() => null)
  const suspended = !!row?.suspended
  const approved = !!row?.approvedAt && !suspended
  return { approved, suspended, available:approved && !!row?.available, row:row||null }
}

// Stop / restart a host WITHOUT disabling their whole account: the conversion role
// goes away (so the data server refuses any request from them) and the host record
// is marked, which takes them out of the call lists. Restarting grants the role back.
export async function reviewHostApplication(application, decision, note = '') {
  if (!application?.userId) throw fail('APPLICATION_NOT_FOUND')
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_review_host_application', {
    p_user_id: application.userId, p_decision: decision, p_note: note || null,
  })
  if (error) {
    const raw = String(error.message || '')
    const codes = ['AUTH_REQUIRED','ADMIN_REQUIRED','ADMIN_PERMISSION_DENIED','APPLICATION_NOT_FOUND','APPLICATION_ALREADY_DECIDED','NOTE_REQUIRED','BAD_DECISION']
    const code = codes.find((item) => raw.includes(item))
    throw fail(code || 'HOST_REVIEW_FAILED', code || raw)
  }
  return data
}

export async function setHostActive({ userId, active, reason }) {
  if (!userId) return false
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_set_host_active', {
    p_user_id: userId, p_active: !!active, p_reason: reason || null,
  })
  if (error) {
    const raw = String(error.message || '')
    const code = ['AUTH_REQUIRED','ADMIN_REQUIRED','ADMIN_PERMISSION_DENIED','HOST_NOT_FOUND'].find((item) => raw.includes(item))
    throw fail(code || 'HOST_STATUS_FAILED', code || raw)
  }
  return !!data
}

export function moneyFor(coins, rate) {
  const n = Number(coins) || 0
  const r = Number(rate) || 0
  return Math.round(n * r * 100) / 100
}

function newKey() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  } catch { /* fall through */ }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

// ── Coins → virtual gift (every account) ────────────────────
// The gift record and the deduction land together in ONE call, and the record's id
// is derived from the caller's own submission key — so a retry (slow network, a
// double tap) can never charge the same gift twice: the second call finds the row
// already there and writes nothing.
export async function redeemGift({ gift, toUserId, toName, idempotencyKey }) {
  const me = auth.getCurrentUser()
  if (!me) throw fail('AUTH_REQUIRED')
  if (!toUserId || toUserId === me.id) throw fail('BAD_RECIPIENT')
  const settings = await loadSettings()
  if (settings.finGiftSpend === false) throw fail('GIFTS_PAUSED')
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const key = String(idempotencyKey || newKey())
  const { data, error } = await supabase.rpc('naya_send_gift', {
    p_to_user: toUserId,
    p_gift_id: String(gift?.id || ''),
    p_op_key: key,
  })
  if (error) {
    const raw = String(error.message || '')
    const code = ['INSUFFICIENT','BAD_RECIPIENT','GIFT_NOT_AVAILABLE','GIFTS_PAUSED','ACCOUNT_SUSPENDED'].find(x => raw.includes(x))
    throw fail(code || 'GIFT_SEND_FAILED', code || raw || 'GIFT_SEND_FAILED')
  }
  const row = data || {}
  const tx = {
    id: row.id,
    fromId: row.from_id,
    toId: row.to_id,
    giftId: row.gift_id,
    icon: row.icon || gift?.icon || '🎁',
    nameAr: row.name_ar || gift?.nameAr || '',
    nameEn: row.name_en || gift?.nameEn || '',
    price: Number(row.price || gift?.price || 0),
    hostShare: Number(row.host_share || 0),
    platformShare: Number(row.platform_share || 0),
    createdAt: row.created_at,
  }
  await logAudit('gift.redeem', { giftId: tx.giftId, toUserId, price: tx.price }, me)
  return tx
}

// ── Coins → money (accounts holding the conversion role only) ──
// Held coins and the request row are written in ONE call: either both land or
// neither does. The request id comes from the caller's submission key, so a repeat
// submission can never hold the same coins twice, and the wallet increment carries
// the balance it needs (it never goes below the amount being held).
export async function requestConversion({ coins, method, account, profile, idempotencyKey }) {
  const me = auth.getCurrentUser()
  if (!me) throw fail('AUTH_REQUIRED')
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const key = String(idempotencyKey || newKey())
  const { data, error } = await supabase.rpc('naya_request_withdrawal', {
    p_amount: Math.floor(Number(coins)||0),
    p_method: method || 'bank',
    p_account: account || '',
    p_op_key: key,
  })
  if (error) {
    const raw=String(error.message||'')
    const code=['NOT_ELIGIBLE','NOT_ENOUGH_EARNINGS','RATE_MISSING','BELOW_MIN','ABOVE_MAX','BAD_AMOUNT','BAD_METHOD','ACCOUNT_REQUIRED'].find(x=>raw.includes(x))
    throw fail(code||'WITHDRAWAL_REQUEST_FAILED',code||raw)
  }
  return data || null
}

// ── Admin review: one winner per step, one refund, payment is its own step ──
// Statuses: pending → under_review → approved → paid. An APPROVED request is only
// cleared to pay; it is never recorded as paid here — money is marked paid only by
// an explicit later action. A rejection refunds the held coins exactly once, in the
// same call that writes the rejection (the row must still be un-refunded).
export async function reviewConversion(request, next, profile, extra = {}) {
  if (!request?.id) throw fail('NOT_FOUND')
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_review_withdrawal', {
    p_request_id: request.id,
    p_decision: next,
    p_payment_ref: extra.paymentRef || null,
  })
  if (error) {
    const raw = String(error.message || '')
    const codes = [
      'AUTH_REQUIRED','ADMIN_REQUIRED','ADMIN_PERMISSION_DENIED','NOT_FOUND',
      'WITHDRAWAL_NOT_FOUND','ALREADY_PROCESSED','INVALID_TRANSITION',
      'NOT_APPROVED','HOST_NOT_ELIGIBLE','PAYMENT_REFERENCE_REQUIRED','BAD_DECISION','FINANCE_PAUSED',
    ]
    const code = codes.find((item) => raw.includes(item))
    throw fail(code || 'WITHDRAWAL_REVIEW_FAILED', code || raw)
  }
  return data || true
}
