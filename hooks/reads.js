import { useMemo } from 'react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { C } from './data'

// Read state for a conversation, kept in its own collection so no message row is
// ever rewritten (messages stay immutable). Two rows per reader:
//
//   read_<channel>_<userId>   only the reader (and the app owner) can read it
//                             -> unread dots on the conversation list
//   seen_<channel>_<userId>   only the OTHER side of that conversation can read it
//                             -> the "seen" mark under the reader's last message
//
// Neither row carries message content, and no third account can read either one.

const THROTTLE_MS = 15000
const lastWrite = new Map()

export async function markRead(channelId, meId, otherId) {
  if (!channelId || !meId) return
  const key = `${channelId}|${otherId || ''}`
  const now = Date.now()
  if (now - (lastWrite.get(key) || 0) < THROTTLE_MS) return
  lastWrite.set(key, now)

  const at = new Date().toISOString()
  const row = { channelId, userId: meId, lastReadAt: at }
  const writes = [
    db.upsertShared(C.chatReads, row, `read_${channelId}_${meId}`, { visibleTo: 'creator-and-admin' })
      .catch(() => null),
  ]
  if (otherId) {
    writes.push(
      db.upsertShared(C.chatReads, row, `seen_${channelId}_${meId}`, { visibleTo: `user:${otherId}` })
        .catch(() => null),
    )
  }
  await Promise.all(writes)
}

// My own read positions: map channelId -> lastReadAt
export function useMyReads(meId) {
  const { data } = useLiveShared(C.chatReads, { limit: 300 })
  return useMemo(() => {
    const map = new Map()
    for (const r of data || []) {
      if (!r || r.userId !== meId || !r.channelId) continue
      if (!String(r.id || '').startsWith('read_')) continue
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
      (r) => r && r.channelId === channelId && r.userId === peerId && String(r.id || '').startsWith('seen_'),
    )
    return row?.lastReadAt || ''
  }, [data, channelId, peerId])
}
