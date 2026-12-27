import { useEffect, useMemo, useRef, useState } from 'react'
import { realtime } from '../lib/realtime'

// One app-wide presence room. Presence is ephemeral (nothing is stored): it answers
// "who has the app open right now", which is what the online dot means. An account
// that turned "show online" off joins without an id, so it never appears online.
const ROOM = 'naya-online'

let room = null
let refs = 0
let cache = []
const listeners = new Set()

function publish(list) {
  cache = Array.isArray(list) ? list : []
  listeners.forEach((fn) => { try { fn(cache) } catch { /* a dead component must not break the room */ } })
}

function identity(profile) {
  if (!profile?.id) return null
  // showOnline === false means invisible: no id is broadcast at all
  const visible = profile.showOnline !== false
  return { userId: visible ? profile.id : '', name: profile.displayName || '', avatar: profile.avatarUrl || '' }
}

function acquire(info) {
  refs += 1
  if (!room) {
    try {
      room = realtime.presence(ROOM, info)
      if (room && typeof room.onSync === 'function') room.onSync(publish)
    } catch {
      room = null
    }
  } else if (room && typeof room.updateInfo === 'function') {
    try { room.updateInfo(info) } catch { /* noop */ }
  }
  return room
}

function release() {
  refs = Math.max(0, refs - 1)
  if (refs === 0 && room) {
    try { room.leave() } catch { /* noop */ }
    room = null
    cache = []
  }
}

// The raw presence list — each entry carries whatever the other side broadcast.
export function useOnline(profile) {
  const [list, setList] = useState(cache)
  const myId = profile?.id

  useEffect(() => {
    if (!myId) return undefined
    const info = identity(profile)
    if (!info) return undefined
    const fn = (l) => setList(l)
    listeners.add(fn)
    acquire(info)
    setList(cache)
    return () => {
      listeners.delete(fn)
      release()
    }
    // the room is joined once per mounted app; identity changes are pushed below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId])

  useEffect(() => {
    if (!myId || !room || typeof room.updateInfo !== 'function') return
    const info = identity(profile)
    if (!info) return
    try { room.updateInfo(info) } catch { /* noop */ }
  }, [myId, profile?.displayName, profile?.avatarUrl, profile?.showOnline])

  return list
}

export function useOnlineIds(profile) {
  const list = useOnline(profile)
  return useMemo(() => {
    const ids = new Set()
    for (const u of list || []) {
      const id = u && (u.userId || u.id)
      if (id) ids.add(id)
    }
    return ids
  }, [list])
}

// Typing indicator for one conversation. A separate room per channel, so two chats
// never see each other's typing state.
export function useTyping(channelId, profile) {
  const [typingIds, setTypingIds] = useState([])
  const roomRef = useRef(null)
  const myId = profile?.id

  useEffect(() => {
    if (!channelId || !myId) return undefined
    let r = null
    try {
      r = realtime.presence(`naya-typing-${channelId}`, { userId: myId, typing: false })
    } catch { r = null }
    if (!r) return undefined
    roomRef.current = r
    if (typeof r.onSync === 'function') {
      r.onSync((list) => {
        const rows = (Array.isArray(list) ? list : [])
          .filter((u) => u && u.typing && (u.userId || u.id) && (u.userId || u.id) !== myId)
          .map((u) => u.userId || u.id)
        setTypingIds(rows)
      })
    }
    return () => {
      roomRef.current = null
      try { r.leave() } catch { /* noop */ }
    }
  }, [channelId, myId])

  const setTyping = (on) => {
    const r = roomRef.current
    if (!r || typeof r.updateInfo !== 'function') return
    try { r.updateInfo({ userId: myId, typing: !!on }) } catch { /* noop */ }
  }

  return { typing: typingIds.length > 0, setTyping }
}
