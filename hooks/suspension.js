import { useMemo } from 'react'
import { supabase } from '../lib/supabase-client.js'
import { useLiveShared } from '../lib/useLive'
import { C } from './data'

// Who is disabled right now.
// Two independent places can say "disabled": the flags row (written by the
// dashboard) and the profile's own `suspended` field. Reading both means a
// check never depends on one write path having succeeded.
export function useSuspendedIds() {
  const { data } = useLiveShared(C.profileFlags, { limit: 800 })
  return useMemo(() => {
    const set = new Set()
    ;(data || []).forEach((f) => { if (f && f.suspended && f.userId) set.add(f.userId) })
    return set
  }, [data])
}

export function isSuspended(profile, suspendedIds) {
  if (!profile) return false
  if (profile.suspended) return true
  return !!(suspendedIds && suspendedIds.has(profile.id))
}

// Disable / re-enable one account. Returns true when the state is stored.
// The flags row is the authoritative write: the dashboard creates it, so the
// row's own write policy (its creator + the group's admins) covers every later
// flip. The profile row gets the same value as a mirror, best-effort — it is
// what stops a disabled person from clearing the flag on their own row.
export async function setUserSuspended(userId, suspended, byId, reason = '') {
  if (!userId) throw new Error('missing user id')
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED')
  const { data, error } = await supabase.rpc('naya_admin_set_user_suspended', {
    p_user_id: userId,
    p_suspended: !!suspended,
    p_reason: reason || null,
  })
  if (error) {
    const raw = String(error.message || '')
    const code = ['AUTH_REQUIRED','ADMIN_REQUIRED','ADMIN_PERMISSION_DENIED','USER_NOT_FOUND'].find((item) => raw.includes(item))
    const e = new Error(code || raw || 'USER_SUSPENSION_FAILED')
    e.code = code || 'USER_SUSPENSION_FAILED'
    throw e
  }
  return !!data
}
