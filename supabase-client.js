/**
 * NAYA's first-party Supabase client.
 * Browser-safe: this module only accepts the project's publishable key.
 * Never place a service_role/secret key in VITE_* variables.
 */
import { createClient } from '@supabase/supabase-js'

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {}
export const SUPABASE_URL = String(env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
export const SUPABASE_PUBLISHABLE_KEY = String(env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '')

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  console.warn('[NAYA] Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
}

export const supabase = SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      global: { headers: { 'X-Client-Info': 'naya-web/1.0.0' } },
    })
  : null

export function requireSupabase() {
  if (!supabase) throw new Error('NAYA backend is not configured. Check the Supabase environment variables.')
  return supabase
}
