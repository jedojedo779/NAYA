import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client.js'
import { C } from './data'

// The group every staff record is bound to. Assistant roles are assigned on this
// group, so role names granted here are the same ones the server rules reference.

// ── The permission catalogue ────────────────────────────────
// Every switch the owner can give or take away, grouped the way the dashboard
// is grouped. A key is stored on the assistant's row; the UI and the actions
// read the same list, so a switch and the button it unlocks never drift apart.
export const PERM_GROUPS = [
  {
    key: 'users', ar: 'المستخدمون', en: 'Users',
    perms: [
      { k: 'users.view', ar: 'مشاهدة المستخدمين', en: 'View users' },
      { k: 'users.search', ar: 'البحث والتصفية', en: 'Search and filter' },
      { k: 'users.profiles', ar: 'مشاهدة الملفات الشخصية', en: 'View profiles' },
      { k: 'users.edit', ar: 'تعديل الحقول المسموح بها', en: 'Edit allowed fields' },
      { k: 'users.block', ar: 'حظر وفك حظر', en: 'Block and unblock' },
      { k: 'users.suspend', ar: 'إيقاف وإعادة تفعيل الحساب', en: 'Suspend and reactivate' },
      { k: 'users.reports', ar: 'مراجعة البلاغات', en: 'Review reports' },
      { k: 'users.support', ar: 'إدارة الدعم', en: 'Manage support' },
    ],
  },
  {
    key: 'hosts', ar: 'المضيفون', en: 'Hosts',
    perms: [
      { k: 'hosts.view', ar: 'مشاهدة طلبات الاستضافة', en: 'View host applications' },
      { k: 'hosts.decide', ar: 'قبول ورفض الطلبات', en: 'Approve and reject applications' },
      { k: 'hosts.info', ar: 'طلب معلومات إضافية', en: 'Request more information' },
      { k: 'hosts.suspend', ar: 'إيقاف المضيف وإعادة تفعيله', en: 'Suspend and reinstate hosts' },
      { k: 'hosts.pricing', ar: 'تعديل أسعار المكالمات', en: 'Edit call pricing' },
      { k: 'hosts.earnings', ar: 'مشاهدة أرباح المضيفين', en: 'View host earnings' },
      { k: 'hosts.reviewWithdraw', ar: 'مراجعة طلبات التحويل', en: 'Review conversion requests' },
      { k: 'hosts.approveWithdraw', ar: 'اعتماد التحويلات أو رفضها', en: 'Approve or reject conversions' },
      { k: 'hosts.payout', ar: 'تسجيل الدفع ومرجع العملية', en: 'Record payouts and references' },
    ],
  },
  {
    key: 'gifts', ar: 'الهدايا', en: 'Gifts',
    perms: [
      { k: 'gifts.view', ar: 'مشاهدة كتالوج الهدايا', en: 'View the gift catalogue' },
      { k: 'gifts.edit', ar: 'إضافة وتعديل الهدايا', en: 'Add and edit gifts' },
      { k: 'gifts.upload', ar: 'رفع الصور وملفات GIF', en: 'Upload images and GIFs' },
      { k: 'gifts.pricing', ar: 'تغيير الأسعار والتصنيفات', en: 'Change prices and categories' },
      { k: 'gifts.toggle', ar: 'تفعيل وإيقاف الهدايا', en: 'Enable and disable gifts' },
      { k: 'gifts.wall', ar: 'إدارة جدار الهدايا وخصوصيته', en: 'Manage the gift wall' },
    ],
  },
  {
    key: 'wallet', ar: 'المحفظة والكوينز', en: 'Wallet and coins',
    perms: [
      { k: 'wallet.view', ar: 'مشاهدة المحافظ', en: 'View wallets' },
      { k: 'wallet.reviewTopups', ar: 'مراجعة طلبات الشحن', en: 'Review top-up requests' },
      { k: 'wallet.approveTopups', ar: 'اعتماد أو رفض طلبات الشحن', en: 'Approve or reject top-ups' },
      { k: 'wallet.packages', ar: 'إدارة الباقات والأسعار', en: 'Manage packages and prices' },
      { k: 'wallet.methods', ar: 'إدارة وسائل الدفع', en: 'Manage payment methods' },
      { k: 'wallet.reports', ar: 'مشاهدة التقارير المالية', en: 'View financial reports' },
    ],
  },
  {
    key: 'content', ar: 'المحتوى والبلاغات', en: 'Content and reports',
    perms: [
      { k: 'content.reports', ar: 'مراجعة البلاغات', en: 'Review reports' },
      { k: 'content.violations', ar: 'التعامل مع المخالفات', en: 'Handle violations' },
      { k: 'content.hide', ar: 'إخفاء المحتوى المخالف', en: 'Hide offending content' },
      { k: 'content.support', ar: 'إدارة طلبات الدعم', en: 'Manage support threads' },
    ],
  },
  {
    key: 'settings', ar: 'الإعدادات', en: 'Settings',
    perms: [
      { k: 'settings.view', ar: 'مشاهدة الإعدادات', en: 'View settings' },
      { k: 'settings.edit', ar: 'تعديل إعدادات محددة', en: 'Edit specific settings' },
      { k: 'settings.notifications', ar: 'إدارة الإشعارات', en: 'Manage notifications' },
      { k: 'settings.privacy', ar: 'إدارة الخصوصية', en: 'Manage privacy' },
      { k: 'settings.app', ar: 'إدارة إعدادات التطبيق', en: 'Manage app settings' },
    ],
  },
]

export const ALL_PERMS = PERM_GROUPS.flatMap((g) => g.perms.map((p) => p.k))

// What each preset starts from — the owner then adjusts any single switch.
export const ROLE_PRESETS = {
  admin: { ar: 'مسؤول مساعد', en: 'Assistant admin', perms: ALL_PERMS },
  moderator: {
    ar: 'مشرف محتوى', en: 'Content moderator',
    perms: [
      'users.view', 'users.search', 'users.profiles', 'users.block', 'users.reports',
      'content.reports', 'content.violations', 'content.hide', 'content.support',
      'gifts.view', 'gifts.toggle', 'hosts.view',
    ],
  },
  finance: {
    ar: 'محاسب', en: 'Accountant',
    perms: [
      'wallet.view', 'wallet.reviewTopups', 'wallet.reports',
      'hosts.view', 'hosts.earnings', 'hosts.reviewWithdraw',
      'users.view', 'gifts.view',
    ],
  },
  support: {
    ar: 'دعم فني', en: 'Support agent',
    perms: ['users.view', 'users.search', 'users.support', 'content.support', 'content.reports'],
  },
  viewer: {
    ar: 'مشاهدة فقط', en: 'Read only',
    perms: ['users.view', 'users.search', 'users.profiles', 'hosts.view', 'gifts.view', 'wallet.view', 'settings.view'],
  },
}

// Powers the owner keeps and that are never handed out, whatever a preset says.
export const OWNER_ONLY = [
  { ar: 'تغيير بريد المالك', en: "Change the owner's email" },
  { ar: 'تغيير ملكية التطبيق', en: 'Change app ownership' },
  { ar: 'إضافة مسؤول أعلى منه', en: 'Add a more powerful admin' },
  { ar: 'تعديل صلاحيات المالك', en: "Edit the owner's permissions" },
  { ar: 'منح نفسه صلاحيات إضافية', en: 'Grant themselves extra permissions' },
  { ar: 'حذف سجل الإدارة', en: 'Delete the admin log' },
  { ar: 'تعديل أو حذف السجلات المالية', en: 'Edit or delete financial records' },
  { ar: 'الوصول إلى أسرار النظام أو مفاتيح الخدمات', en: 'Reach system secrets or service keys' },
]

function cleanPerms(list) {
  const set = new Set(Array.isArray(list) ? list : [])
  // an unknown key would look granted in the UI while unlocking nothing
  return ALL_PERMS.filter((k) => set.has(k))
}

// ── The owner's own access ──────────────────────────────────
// The builder account always holds everything — this is the one anchor that
// cannot be revoked from inside the app.
export async function myAccess() {
  if (auth.isAppOwner()) {
    return { owner: true, perms: ALL_PERMS, roleKey: 'owner', active: true, row: null }
  }
  const user = auth.getCurrentUser()
  if (!user) return { owner: false, perms: [], roleKey: null, active: false, row: null }
  try {
    const rows = await db.selectShared(C.adminTeam, { userId: user.id }, { limit: 5 })
    const row = (rows || [])[0]
    if (!row) return { owner: false, perms: [], roleKey: null, active: false, row: null }
    const expired = row.expiresAt ? new Date(row.expiresAt).getTime() < Date.now() : false
    const active = row.active !== false && !expired
    return {
      owner: false,
      perms: active ? cleanPerms(row.perms) : [],
      roleKey: row.roleKey || 'custom',
      active,
      expired,
      row,
    }
  } catch {
    // a failed read must not look like a grant
    return { owner: false, perms: [], roleKey: null, active: false, row: null }
  }
}

export function has(access, perm) {
  if (!access) return false
  if (access.owner) return true
  return (access.perms || []).includes(perm)
}

export function hasAny(access, permList) {
  if (!access) return false
  if (access.owner) return true
  return (permList || []).some((p) => (access.perms || []).includes(p))
}

// ── The roster ──────────────────────────────────────────────
export async function loadTeam() {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_list_team')
  if (error) throw error
  return Array.isArray(data) ? data : []
}

// Resolves the email against Supabase Auth on the server, then stores a validated
// permission set in the NAYA admin roster. No platform group role is involved.
export async function addAssistant({ email, nameAr, nameEn, roleKey, perms, days, note }) {
  const mail = String(email || '').trim().toLowerCase()
  if (!mail || !mail.includes('@')) {
    const e = new Error('EMAIL_REQUIRED'); e.code = 'EMAIL_REQUIRED'; throw e
  }
  if (!auth.isAppOwner()) {
    const e = new Error('OWNER_ONLY'); e.code = 'OWNER_ONLY'; throw e
  }
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED')
  const preset = ROLE_PRESETS[roleKey]
  const grant = cleanPerms(perms && perms.length ? perms : (preset ? preset.perms : []))
  const { data, error } = await supabase.rpc('naya_admin_add_team_member', {
    p_email: mail,
    p_name_ar: nameAr || null,
    p_name_en: nameEn || null,
    p_role_key: roleKey || 'custom',
    p_perms: grant,
    p_days: Number(days) > 0 ? Math.min(3650, Math.floor(Number(days))) : null,
    p_note: note || null,
  })
  if (error) {
    const raw = String(error.message || '')
    const code = ['AUTH_REQUIRED','OWNER_ONLY','EMAIL_REQUIRED','BAD_ROLE','USER_NOT_FOUND','PROFILE_NOT_FOUND','ALREADY_ASSISTANT'].find((x) => raw.includes(x))
    const e = new Error(code || raw || 'ADMIN_ADD_FAILED'); e.code = code || 'ADMIN_ADD_FAILED'; throw e
  }
  return data
}

export async function updateAssistant(userId, patch) {
  if (!userId) throw new Error('ADMIN_MEMBER_NOT_FOUND')
  if (!auth.isAppOwner()) { const e = new Error('OWNER_ONLY'); e.code = 'OWNER_ONLY'; throw e }
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED')
  const data = {}
  if (patch.nameAr !== undefined) data.nameAr = patch.nameAr
  if (patch.nameEn !== undefined) data.nameEn = patch.nameEn
  if (patch.roleKey !== undefined) data.roleKey = patch.roleKey
  if (patch.note !== undefined) data.note = patch.note
  if (patch.perms !== undefined) data.perms = cleanPerms(patch.perms)
  if (patch.active !== undefined) data.active = !!patch.active
  if (patch.expiresAt !== undefined) data.expiresAt = patch.expiresAt || ''
  const { data: row, error } = await supabase.rpc('naya_admin_update_team_member', { p_user_id: userId, p_patch: data })
  if (error) throw error
  return row
}

export async function removeAssistant(userId) {
  if (!userId) throw new Error('ADMIN_MEMBER_NOT_FOUND')
  if (!auth.isAppOwner()) { const e = new Error('OWNER_ONLY'); e.code = 'OWNER_ONLY'; throw e }
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_remove_team_member', { p_user_id: userId })
  if (error) throw error
  return !!data
}

export function initialOf(name) {
  return String(name || '?').trim().charAt(0).toUpperCase()
}
