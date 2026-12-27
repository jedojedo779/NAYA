import { supabase } from '../lib/supabase-client.js'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { C } from './data'

export async function publishWallRow() { return true }
export async function flushWallRetries() { return { sent: 0, left: 0 } }
export async function publishGiftWall(userId) {
  if (!userId || !supabase) return 0
  const { data, error } = await supabase.rpc('naya_reconcile_gift_wall')
  if (error) throw error
  return Number(data || 0)
}
export async function hideGiftWall(userId) {
  if (!userId || !supabase) return 0
  if (auth.getCurrentUser()?.id !== userId) throw new Error('WALL_OWNER_ONLY')
  const { data, error } = await supabase.rpc('naya_set_gift_wall_visibility', { p_enabled: false })
  if (error) throw error
  return Number(data || 0)
}
export async function syncGiftWall(userId, enabled) {
  if (!userId || !supabase) return 0
  const { data, error } = await supabase.rpc('naya_set_gift_wall_visibility', { p_enabled: !!enabled })
  if (error) throw error
  return Number(data || 0)
}
export async function myWallRows(userId) {
  if (!userId) return []
  return db.selectShared(C.giftWall, { toId: userId }, { limit: 500 })
}
