/**
 * Messaging helper — direct messages and group chat for generated apps.
 * Supports real-time message delivery via Supabase Realtime.
 * Requires Auth — user must be signed in to use messaging.
 */

import { createClient } from '@supabase/supabase-js'
import { getSupabaseToken, getRealtimeTokenFor, replaceRefusedToken } from './_supabase-token'
import { realtimeClientOptions, registerRealtimeClient, holdFittingToken } from './_realtime-options'
import { bundleRealtimeHome } from './_realtime-home'
import { chatTopic, notePageMoved, privateChannels, REALTIME_MOVED_EVENT } from './_realtime-home'
import { tokenRefusal } from './_live-broadcast'
import { CLOSED_SPREAD_MS } from './_realtime-share'
import { unsubscribeHandle } from './_unsubscribe'
import { createSeen, isOldNews, later, pickMissed, CATCH_UP_MIN_GAP_MS, ECHO_WAIT_MS, LATE_JOIN_MS } from './_messaging-catchup'
import { hasUnsignedPrivateFile, inOrderWithFileLinks } from './_private-files'

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID

let _clientPromise = null
let _home = null // where this page's chat connects (cells M2b): its app's cell names it

function getClient() {
  if (_clientPromise) return _clientPromise
  _clientPromise = (async () => {
    // The app's cell says where its Realtime is (_realtime-home.js); a server that
    // names none leaves the bundle's own, as before cells.
    const home = bundleRealtimeHome()
    if (!home.url || !home.publishableKey) return null
    _home = home
    // Same background-survivable keep-alive as db.js (_realtime-options.js), and
    // re-authenticated on every sign-in / sign-out / team login like it.
    const client = createClient(home.url, home.publishableKey, realtimeClientOptions(home))
    registerRealtimeClient(client, home)
    const token = home.kid ? await getRealtimeTokenFor(home) : await getSupabaseToken()
    if (token) {
      try { await client.realtime.setAuth(token) }
      catch (e) { console.warn('[messaging] setAuth failed:', e) }
    }
    return client
  })()
  return _clientPromise
}

function fromRow(row) {
  return {
    id: row.id,
    channelId: row.channel_id,
    senderId: row.sender_id,
    content: row.content,
    type: row.type,
    metadata: row.metadata,
    createdAt: row.created_at,
  }
}

// ── What this page knows of each conversation (delivery ledger P52, 2026-10-20) ──
// The newest message the page has seen — from the app's own getMessages /
// getChannels, a send, a live event — and the ids the app fetched itself. A
// catch-up read hands onMessage only what is newer than the page's newest at
// the moment it went away, and never an id the app already has.
const _known = new Map() // channelId → { loaded, newest, fetched }

function knownOf(channelId) {
  let k = _known.get(channelId)
  if (!k) { k = { loaded: false, newest: null, fetched: createSeen() }; _known.set(channelId, k) }
  return k
}

/** `loaded`: the list is the conversation's latest page (or the whole of it). */
function noteKnown(channelId, messages, { loaded = false, fetched = false } = {}) {
  if (typeof channelId !== 'string' || !channelId) return
  const k = knownOf(channelId)
  if (loaded) k.loaded = true
  for (const m of messages || []) {
    if (!m) continue
    k.newest = later(k.newest, m.createdAt)
    if (fetched) k.fetched.add(m.id)
  }
}

// Local copy ON PURPOSE — do not rewire onto _realtime-share.js. These are
// per-conversation channels on app_messages (narrow server-side filter), so
// they must keep reference-counted teardown; the shared core retains its one
// app_data channel for the page lifetime instead. Deferred cleanup keeps
// StrictMode double-mounts from tripping Supabase's "cannot add callbacks
// after subscribe()" error. Known pre-existing limit: a re-join racing the
// async removeChannel can strand ONE conversation's live updates until reload.
const _sharedChannels = new Map() // name → entry

// Each message reaches a conversation's listeners once: the live event, send()'s
// own message and a catch-up read can all carry the same id. Listeners get the
// formatted message (the same shape as getMessages), each its own copy as before.
function deliver(entry, msg) {
  if (!msg || typeof msg.id !== 'string' || entry.shown.has(msg.id)) return
  entry.shown.add(msg.id)
  noteKnown(entry.channelId, [msg])
  for (const fn of [...entry.listeners]) {
    try { fn({ ...msg }) } catch (e) { console.error('[messaging] listener error:', e) }
  }
}

function _joinSharedChannel(client, channelId, buildChannel, listener, { late = false } = {}) {
  const name = `messages:${channelId}`
  let entry = _sharedChannels.get(name)
  if (entry) {
    if (entry.cleanupTimer) {
      clearTimeout(entry.cleanupTimer)
      entry.cleanupTimer = null
    }
    entry.listeners.add(listener)
    if (entry.closed) entry.reopen.schedule(CLOSED_SPREAD_MS)
  } else {
    entry = { channelId, channel: null, listeners: new Set([listener]), cleanupTimer: null, shown: createSeen(), joined: false, gap: null, closed: false, reopen: null }
    _sharedChannels.set(name, entry)
    watchPageReturns()
    // A join that waited (cells M2b: for where to connect, or a token its cell trusts)
    // missed what was sent meanwhile: its first SUBSCRIBED catches up from the page's newest.
    if (late) openGap(entry)
    // A live message comes straight from the database: a private file in it
    // still has its stable address, so that one message is read again through
    // the server (catchUp), which hands back working links (_private-files.js).
    const live = inOrderWithFileLinks(
      (msg) => deliver(entry, msg),
      (msg) => hasUnsignedPrivateFile(msg && msg.metadata),
      async (msg) => {
        const at = Date.parse(msg.createdAt)
        if (Number.isNaN(at)) return null
        const messages = await fetchCatchUpMessages([{ id: msg.channelId, after: new Date(at - 1).toISOString() }])
        return messages.find((m) => m && m.id === msg.id) || null
      },
    )
    const open = () => { entry.channel = buildChannel((payload) => {
      if (!payload || !payload.new) return
      const msg = fromRow(payload.new)
      if (!isOldNews(msg.createdAt, knownOf(channelId).newest)) live(msg)
    }).subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn(`[messaging] realtime channel ${status} on ${name}`, err || '')
        entry.joined = false
        openGap(entry)
        // Refused for the token itself (cells M2b): one fresh token, which the
        // channel's own rejoin then carries.
        if (status === 'CHANNEL_ERROR' && tokenRefusal(err)) {
          void replaceRefusedToken(_home).then((fresh) => {
            if (fresh) { try { Promise.resolve(client.realtime.setAuth(fresh)).catch(() => {}) } catch { /* the next rejoin asks again */ } }
          }).catch(() => {})
        }
      } else if (status === 'CLOSED') {
        entry.joined = false
        openGap(entry)
        // We leave a conversation only when nobody listens to it. Anything else is Realtime
        // closing it, and the library never comes back from that (review R, 2026-11-04).
        if (_sharedChannels.get(name) === entry && entry.listeners.size > 0) {
          console.warn(`[messaging] realtime channel closed by the server on ${name}; opening it again`)
          entry.closed = true
          entry.reopen.schedule(CLOSED_SPREAD_MS)
        }
      } else if (status === 'SUBSCRIBED') {
        entry.joined = true
        if (entry.gap) scheduleCatchUp()
      }
    }) }
    entry.reopen = retryLadder(async () => {
      if (_sharedChannels.get(name) !== entry || !entry.closed) return
      try {
        // As the first join: a cell's conversation only with a token that cell trusts.
        if (await holdFittingToken(client)) {
          if (_sharedChannels.get(name) !== entry || !entry.closed) return
          entry.closed = false
          open()
          return
        }
      } catch (e) {
        entry.closed = true
        console.warn(`[messaging] realtime channel could not be opened again on ${name}:`, e)
      }
      entry.reopen.schedule(CLOSED_SPREAD_MS)
    })
    open()
  }
  return () => {
    const cur = _sharedChannels.get(name)
    if (!cur) return
    cur.listeners.delete(listener)
    if (cur.listeners.size === 0 && !cur.cleanupTimer) {
      cur.cleanupTimer = setTimeout(() => {
        if (cur.listeners.size === 0) {
          cur.reopen.cancel()
          // A channel Realtime closed is gone already, and removing it would drop the topic from the client.
          if (!cur.closed) client.removeChannel(cur.channel)
          _sharedChannels.delete(name)
        }
      }, 0)
    }
  }
}

// ── Catching up (delivery ledger P52, 2026-10-20) ─────────────────────────────
// The change stream replays nothing: whatever was sent while this page's
// connection was down never reaches onMessage. A gap opens when a
// conversation's channel errors / times out / closes, when the page is hidden
// and when the browser goes offline; it remembers the newest message the page
// had then. When the channel is back, the page is visible again or the browser
// is online again, ONE read asks for every listened-to conversation with an
// open gap (messaging action `catchUp`) and onMessage gets what came in
// between, in time order. At most once per CATCH_UP_MIN_GAP_MS; no gap = no
// request. App code sees no new event — only messages it had not been handed.
function openGap(entry) {
  if (entry.gap) return
  const k = _known.get(entry.channelId)
  // An empty conversation the app has loaded: every message counts ('').
  entry.gap = { since: k && k.loaded ? (k.newest || '') : (k && k.newest) || null }
}

let _watching = false
function watchPageReturns() {
  if (_watching) return
  _watching = true
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const openAll = () => { for (const e of _sharedChannels.values()) openGap(e) }
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') openAll()
      else if (document.visibilityState === 'visible') scheduleCatchUp()
    })
    window.addEventListener('offline', openAll)
    window.addEventListener('online', () => scheduleCatchUp())
  } catch { /* a runtime without these events catches up on reconnects only */ }
}

let _lastCatchUpAt = 0
let _catchUpTimer = null
let _catchUpRunning = false
let _catchUpAgain = false

function scheduleCatchUp() {
  if (_catchUpTimer) return
  const wait = Math.max(0, _lastCatchUpAt + CATCH_UP_MIN_GAP_MS - Date.now())
  _catchUpTimer = setTimeout(() => { _catchUpTimer = null; void runCatchUp() }, wait)
}

async function runCatchUp() {
  if (_catchUpRunning) { _catchUpAgain = true; return }
  const ask = []
  for (const entry of _sharedChannels.values()) {
    if (!entry.gap || !entry.listeners.size) continue
    if (entry.gap.since === null) { entry.gap = null; continue } // nothing loaded before it went away: nothing to compare with
    ask.push(entry)
  }
  if (!ask.length) return
  _catchUpRunning = true
  _lastCatchUpAt = Date.now()
  try {
    const messages = await fetchCatchUpMessages(ask.map((e) => ({ id: e.channelId, after: e.gap.since })))
    for (const entry of ask) {
      const k = _known.get(entry.channelId)
      const mine = messages.filter((m) => m && m.channelId === entry.channelId)
      for (const m of pickMissed(mine, { since: entry.gap.since, seen: [entry.shown, k ? k.fetched : createSeen()] })) deliver(entry, m)
      // Back on the stream: the gap is closed. Still off it: what came after
      // this read is still missed — keep the gap open from here.
      if (entry.joined) entry.gap = null
      else { const kk = _known.get(entry.channelId); entry.gap = { since: (kk && kk.newest) || entry.gap.since } }
    }
  } catch {
    /* the gap stays open; the next return (reconnect / visible / online) asks again */
  } finally {
    _catchUpRunning = false
    if (_catchUpAgain) { _catchUpAgain = false; scheduleCatchUp() }
  }
}

// ─────────────────────────────────────────────
// Supabase-backed messaging API
// ─────────────────────────────────────────────

async function requireUserId() {
  const client = await getClient()
  if (!client) throw new Error('NAYA Supabase is not configured.')
  const { data, error } = await client.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('سجّل الدخول لاستخدام المحادثات.')
  return { client, userId: data.user.id }
}
function channelShape(row) {
  return { id: row.id, type: row.type, name: row.name || '', createdAt: row.created_at }
}
function messageShape(row) {
  return { id: row.id, channelId: row.channel_id, senderId: row.sender_id, content: row.content, type: row.type, metadata: row.metadata || {}, createdAt: row.created_at }
}

// Reconnect catch-up is a normal RLS-protected Supabase read. The old Whacka
// catchUp route no longer exists in NAYA and must never be called.
async function fetchCatchUpMessages(channels) {
  const { client } = await requireUserId()
  const pages = await Promise.all((channels || []).filter((x) => x?.id && x?.after).map(async (item) => {
    const { data, error } = await client.from('app_messages').select('*')
      .eq('channel_id', item.id).gt('created_at', item.after)
      .order('created_at', { ascending: true }).limit(200)
    if (error) throw error
    return (data || []).map(messageShape)
  }))
  return pages.flat().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
}

export const messaging = {
  async createDM(userId) {
    const { client } = await requireUserId()
    const { data, error } = await client.rpc('naya_create_dm', { target_user: userId })
    if (error) throw error
    return channelShape(data)
  },

  async createGroup(options = {}) {
    const { client } = await requireUserId()
    const { data, error } = await client.rpc('naya_create_group', {
      group_name: options.name || 'Group',
      member_ids: Array.isArray(options.members) ? options.members : [],
    })
    if (error) throw error
    return channelShape(data)
  },

  async send(channelId, message = {}) {
    const { client, userId } = await requireUserId()
    let content = message.text || message.content || ''
    let type = 'text'
    let metadata = {}
    if (message.image) { type='image'; metadata={ imageUrl:message.image }; content=content||'[Image]' }
    else if (message.audio) { type='audio'; metadata={ audioUrl:message.audio, duration:message.duration }; content=content||'[Audio]' }
    else if (message.file) { type='file'; metadata={ fileUrl:message.file, fileName:message.fileName }; content=content||'[File]' }
    const { data, error } = await client.from('app_messages').insert({ channel_id:channelId, sender_id:userId, content, type, metadata }).select('*').single()
    if (error) throw error
    const sent = messageShape(data)
    noteKnown(channelId,[sent])
    const entry = _sharedChannels.get(`messages:${channelId}`)
    if (entry) setTimeout(() => { if (_sharedChannels.get(`messages:${channelId}`)===entry) deliver(entry,sent) }, ECHO_WAIT_MS)
    return sent
  },

  async getMessages(channelId, options = {}) {
    const { client } = await requireUserId()
    const limit = Math.max(1,Math.min(Number(options.limit)||50,100))
    let query = client.from('app_messages').select('*').eq('channel_id',channelId).order('created_at',{ascending:false}).limit(limit)
    if (options.before) query = query.lt('created_at',options.before)
    const { data, error } = await query
    if (error) throw error
    const messages = (data||[]).reverse().map(messageShape)
    noteKnown(channelId,messages,{loaded:!options.before,fetched:true})
    return messages
  },

  async getChannels() {
    const { client, userId } = await requireUserId()
    const { data, error } = await client.from('app_channels').select('id,type,name,created_at,app_channel_members!inner(user_id)').eq('app_channel_members.user_id',userId).order('created_at',{ascending:false})
    if (error) throw error
    const channels = []
    for (const row of data||[]) {
      const { data: lastRows } = await client.from('app_messages').select('*').eq('channel_id',row.id).order('created_at',{ascending:false}).limit(1)
      const lastMessage = lastRows?.[0] ? messageShape(lastRows[0]) : null
      const ch = { ...channelShape(row), lastMessage }
      if (row.type==='direct') {
        const { data: peers } = await client.rpc('naya_dm_peer', { target_channel: row.id })
        const profile = peers?.[0]
        if (profile) ch.otherUser = { id:profile.id, displayName:profile.display_name, avatarUrl:profile.avatar_url }
      }
      channels.push(ch)
      if (lastMessage) noteKnown(row.id,[lastMessage],{loaded:true})
    }
    return channels
  },

  /**
   * Subscribe to real-time messages in a channel.
   * The callback fires for every new message sent by any member.
   *
   * @param {string} channelId
   * @param {function} callback - Called with message object
   * @returns {(() => void) & { unsubscribe: () => void }} — call it, or its .unsubscribe()
   *
   * @example
   * const sub = messaging.onMessage(channelId, (msg) => {
   *   console.log(`${msg.senderId}: ${msg.content}`)
   * })
   * // Later: sub.unsubscribe()
   */
  onMessage(channelId, callback) {
    let stopped = false
    let cleanup = null
    const askedAt = Date.now()

    const start = async (attempt) => {
      const client = await getClient()
      if (stopped || !client) return
      const home = _home
      // A cell page joins only with a token that cell trusts — never the public key,
      // which would read as nobody and silently get no message (cells M2b) — and the
      // client that joins holds it.
      if (!(await holdFittingToken(client))) {
        if (stopped) return
        console.warn(`[messaging] no realtime token this app's cell trusts yet — ${channelId} joins later`)
        setTimeout(() => { void start(attempt + 1) }, Math.min(300_000, 15_000 * 2 ** Math.min(attempt, 4)))
        return
      }
      if (stopped) return

      // The conversation's topic: messages:<id> where the cell takes public channels,
      // <app>:m:<id> (its members only) where it takes private ones only.
      const name = chatTopic(home, PROJECT_ID, channelId)
      const listener = (msg) => callback(msg)
      const unsubscribe = _joinSharedChannel(client, channelId, (fanout) =>
        client.channel(name, privateChannels(home) ? { config: { private: true } } : undefined).on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'app_messages', filter: `channel_id=eq.${channelId}` },
          fanout,
        ).on('broadcast', { event: REALTIME_MOVED_EVENT }, () => notePageMoved()),
      listener, { late: Date.now() - askedAt > LATE_JOIN_MS })

      if (stopped) unsubscribe()
      else cleanup = unsubscribe
    }
    void start(0)

    return unsubscribeHandle(() => {
      stopped = true
      if (cleanup) cleanup()
    })
  },
}
