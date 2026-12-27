import { useMemo } from 'react'
import { useLiveShared } from '../lib/useLive'
import { C } from './data'
import { supabase } from '../lib/supabase-client.js'

// Read state is one row per user and conversation in Supabase chat_reads.
// A user can read their own row; other members of that same conversation can see
// the timestamp needed for the "seen" mark. No message content is stored here.

const THROTTLE_MS = 15000
const lastWrite = new Map()

export async function markRead(channelId, meId, otherId) {
  if (!channelId || !meId || !supabase) return
  const key = `${channelId}|${meId}`
  const now = Date.now()
  if (now - (lastWrite.get(key) || 0) < THROTTLE_MS) return
  lastWrite.set(key, now)

  const { error } = await supabase.from('chat_reads').upsert({
    channel_id: channelId,
    user_id: meId,
    last_read_at: new Date().toISOString(),
  }, { onConflict: 'user_id,channel_id' })
  if (error) throw error
}

// My own read positions: map channelId -> lastReadAt
export function useMyReads(meId) {
  const { data } = useLiveShared(C.chatReads, { limit: 300 })
  return useMemo(() => {
    const map = new Map()
    for (const r of data || []) {
      if (!r || r.userId !== meId || !r.channelId) continue
      map.set(r.channelId, r.lastReadAt || '')
    }
    return map
  }, [data, meId])
}

// The other side's read position for one conversation
export function usePeerReadAt(channelId, peerId) {
  const { data } = useLiveShared(C.chatReads, { limit: 300 })
  return useMemo(() => {
    if (!channelId || !peerId) return ''
    const row = (data || []).find(
      (r) => r && r.channelId === channelId && r.userId === peerId,
    )
    return row?.lastReadAt || ''
  }, [data, channelId, peerId])
}
