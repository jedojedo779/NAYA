import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { useLiveShared } from '../lib/useLive'
import { GROUP } from './data'

/**
 * Real peer-to-peer video between two devices (WebRTC).
 *
 * Signalling rides on the app's own data: each side owns ONE row in `call_signals`
 * (readable by the other side only), holding its offer, its answer and the ICE
 * candidates it gathered. No extra service, no secret key, and the rows survive a
 * reload — the person who was called finds the offer waiting when they accept.
 *
 * A direct connection uses free public STUN servers. When two networks refuse a
 * direct path (mobile carrier NAT, strict corporate firewalls) a TURN relay is
 * required — that is a paid third-party service and is NOT configured here, so
 * this hook reports the failure honestly instead of pretending to be connected.
 *
 * Every negotiation carries a session id (see `sessionOf`). Without it a media
 * restart on one side used to hand the other side a stale answer it could never
 * apply, and the call sat at "failed" although both devices were fine. Now an
 * offer/answer is applied only when it belongs to the negotiation in progress, and
 * the caller opens a fresh negotiation when it is handed one it can no longer use.
 */
export const SIGNALS = 'call_signals'

const FALLBACK_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

const METERED_DOMAIN = (import.meta.env.VITE_METERED_DOMAIN || '').trim()
const METERED_TURN_API_KEY = (import.meta.env.VITE_METERED_TURN_API_KEY || '').trim()

/**
 * Metered's credential-scoped API key is designed to be used by clients.
 * It can only retrieve ICE servers for its own TURN credential; never use the
 * account-wide Secret Key here. If Metered is not configured or unavailable,
 * retain STUN-only connectivity rather than preventing direct peer calls.
 */
async function loadIceServers() {
  if (!METERED_DOMAIN || !METERED_TURN_API_KEY) return FALLBACK_ICE_SERVERS
  try {
    const domain = METERED_DOMAIN.replace(/^https?:\\/\\//i, '').replace(/\\/$/, '')
    const response = await fetch(
      `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(METERED_TURN_API_KEY)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
    )
    if (!response.ok) throw new Error(`Metered returned HTTP ${response.status}`)
    const iceServers = await response.json()
    if (!Array.isArray(iceServers) || !iceServers.some((server) => String(server?.urls || '').startsWith('turn'))) {
      throw new Error('Metered returned no usable TURN servers')
    }
    return iceServers
  } catch (error) {
    console.warn('[NAYA WebRTC] Could not load Metered TURN servers; using STUN fallback.', error)
    return FALLBACK_ICE_SERVERS
  }
}

const CONNECT_TIMEOUT_MS = 30000
// a signalling row is rewritten on every batch of candidates; keeping the tail is
// enough for ICE and stops the row from growing without limit
const MAX_CANDS = 60

function docId(callId, role) {
  return `${callId}--${role}`
}

function newSession() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** A description with no session is from an older build: treat it as matching. */
function sameSession(value, session) {
  if (!value || !session) return true
  return value === session
}

/**
 * A candidate belongs to exactly one negotiation. One stamped with a session this
 * side has not reached yet must NOT be handed to the browser — it would be rejected
 * and then never retried. An unstamped candidate is from an older build: allowed.
 */
function candidateMatches(cand, wanted) {
  if (!cand?.n) return true
  if (!wanted) return false
  return cand.n === wanted
}

/** Remove this side's signalling row when the call is over. Best effort. */
export async function clearSignals(callId, role) {
  if (!callId || !role) return
  try { await db.deleteShared(SIGNALS, docId(callId, role)) } catch { /* already gone */ }
}

/**
 * progress values (the UI shows exactly this, never a guess):
 *   'idle'        nothing started
 *   'waiting'     offer/answer written, the other side has not answered yet
 *   'connecting'  descriptions exchanged, ICE is negotiating
 *   'connected'   the peer connection reports 'connected' — media really flows
 *   'failed'      could not connect (usually a network that needs a TURN relay)
 */
export function useWebRTC({ callId, role, peerId, localStream, enabled }) {
  const me = auth.getCurrentUser()
  const [remoteStream, setRemoteStream] = useState(null)
  const [progress, setProgress] = useState('idle')
  const [pcVersion, setPcVersion] = useState(0)
  const [restartGen, setRestartGen] = useState(0)

  const myDocId = callId && role ? docId(callId, role) : ''
  const peerDocId = callId && role ? docId(callId, role === 'caller' ? 'callee' : 'caller') : ''

  const pcRef = useRef(null)
  // this side's connection generation — every description and candidate is stamped
  const genRef = useRef('')
  const localCandsRef = useRef([])
  // caller: the session of the offer it is currently waiting to have answered
  const offerSessionRef = useRef('')
  // callee: the offer session it already applied to this connection
  const appliedOfferRef = useRef('')
  // caller: the answer sdp it already applied (so it is never applied twice)
  const appliedAnswerRef = useRef('')
  // callee: the answer session it published with its last answer
  const answerSessionRef = useRef('')
  const restartedRef = useRef(false)
  const appliedCandsRef = useRef(new Set())
  const writeTimerRef = useRef(null)
  const offerMadeRef = useRef(false)

  const { data: rows } = useLiveShared(SIGNALS, {
    filters: { callId: callId || '__none__' },
    limit: 10,
  })

  const peerDoc = (rows || []).find((r) => r && r.id === peerDocId) || null

  const saveMine = useCallback(async (patch) => {
    if (!myDocId || !me?.id || !callId || !peerId) return
    const payload = { callId, fromId: me.id, toId: peerId, ...patch }
    try {
      const existing = await db.getShared(SIGNALS, myDocId).catch(() => null)
      if (existing) await db.updateShared(SIGNALS, myDocId, patch)
      else {
        await db.insertShared(SIGNALS, payload, myDocId, {
          groupId: GROUP,
          visibleTo: 'user:' + peerId,
        })
      }
    } catch {
      // the row may have appeared between the read and the insert — update instead
      try { await db.updateShared(SIGNALS, myDocId, patch) } catch { /* signalling is best effort */ }
    }
  }, [callId, myDocId, me?.id, peerId])

  const queueCandidate = useCallback((cand) => {
    const stamped = { ...cand, n: genRef.current }
    localCandsRef.current = [...localCandsRef.current, stamped].slice(-MAX_CANDS)
    if (writeTimerRef.current) return
    writeTimerRef.current = setTimeout(() => {
      writeTimerRef.current = null
      saveMine({ cands: localCandsRef.current })
    }, 400)
  }, [saveMine])

  // ── the peer connection itself ──────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || !callId || !localStream || typeof RTCPeerConnection === 'undefined') return undefined

    let cancelled = false
    let pc = null

    ;(async () => {
      const iceServers = await loadIceServers()
      if (cancelled) return

      pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 2 })
      pcRef.current = pc
    // a fresh connection is a fresh negotiation: nothing from the previous one is
    // carried over, which is what keeps a restart from being rejected as stale
    genRef.current = newSession()
    appliedOfferRef.current = ''
    appliedAnswerRef.current = ''
    appliedCandsRef.current = new Set()
    restartedRef.current = false
    offerMadeRef.current = false
    localCandsRef.current = []

    localStream.getTracks().forEach((track) => {
      try { pc.addTrack(track, localStream) } catch { /* already added */ }
    })

    pc.ontrack = (ev) => {
      const stream = ev.streams && ev.streams[0]
      setRemoteStream(stream || new MediaStream([ev.track]))
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) queueCandidate(ev.candidate.toJSON())
    }

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState
      if (s === 'connected') setProgress('connected')
      else if (s === 'failed') setProgress('failed')
      else if (s === 'connecting' || s === 'new') setProgress((p) => (p === 'connected' ? p : 'connecting'))
      else if (s === 'disconnected') setProgress((p) => (p === 'failed' ? p : 'connecting'))
    }

      setPcVersion((n) => n + 1)
    })().catch((error) => {
      if (!cancelled) {
        console.warn('[NAYA WebRTC] Could not initialize peer connection.', error)
        setProgress('failed')
      }
    })

    return () => {
      cancelled = true
      if (pc) {
        try { pc.onicecandidate = null; pc.ontrack = null; pc.onconnectionstatechange = null } catch { /* gone */ }
        try { pc.close() } catch { /* gone */ }
        if (pcRef.current === pc) pcRef.current = null
      }
      if (writeTimerRef.current) { clearTimeout(writeTimerRef.current); writeTimerRef.current = null }
      setRemoteStream(null)
      setProgress('idle')
    }
  }, [enabled, callId, localStream, queueCandidate, restartGen])

  // ── the caller writes the offer once the connection exists ──────────────────
  useEffect(() => {
    const pc = pcRef.current
    if (!enabled || !pc || role !== 'caller' || offerMadeRef.current) return
    offerMadeRef.current = true
    const session = genRef.current
    ;(async () => {
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        offerSessionRef.current = session
        await saveMine({ offer: { type: offer.type, sdp: offer.sdp, session } })
        setProgress('waiting')
      } catch {
        setProgress('failed')
      }
    })()
  }, [enabled, role, pcVersion, saveMine])

  // ── react to the other side's row: answer an offer, or take an answer ───────
  const offerSdp = peerDoc?.offer?.sdp || ''
  const offerSession = peerDoc?.offer?.session || ''
  const answerSdp = peerDoc?.answer?.sdp || ''
  const answerSession = peerDoc?.answer?.session || ''
  const answerForOffer = peerDoc?.answer?.offer || ''
  const candsLen = Array.isArray(peerDoc?.cands) ? peerDoc.cands.length : 0

  useEffect(() => {
    const pc = pcRef.current
    if (!enabled || !pc || !peerDoc) return undefined
    let cancelled = false

    ;(async () => {
      try {
        // the person who was called answers the waiting offer — including a NEW offer,
        // which is how the caller's own media restart is picked up on this side
        if (role === 'callee' && offerSdp && pc.signalingState === 'stable' && appliedOfferRef.current !== (offerSession || offerSdp)) {
          appliedOfferRef.current = offerSession || offerSdp
          await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp })
          if (cancelled) return
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          const session = genRef.current
          answerSessionRef.current = session
          await saveMine({ answer: { type: answer.type, sdp: answer.sdp, session, offer: offerSession || offerSdp } })
          setProgress('connecting')
        }

        // the caller takes the answer — only one that belongs to the offer it is
        // waiting on, and only once
        if (role === 'caller' && answerSdp && sameSession(answerForOffer, offerSessionRef.current)) {
          if (appliedAnswerRef.current !== answerSdp) {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp })
              appliedAnswerRef.current = answerSdp
              // the candidates that belong to THIS answer are the ones the callee
              // stamped with this session
              answerSessionRef.current = answerSession || answerSdp
              setProgress('connecting')
            } else if (appliedAnswerRef.current) {
              // the other side renegotiated on a connection we already settled: open a
              // fresh one instead of reporting a connection that is not there
              if (!restartedRef.current) {
                restartedRef.current = true
                setRestartGen((n) => n + 1)
              }
              return
            }
          }
        }

        // candidates only make sense inside the negotiation they were gathered for
        if (Array.isArray(peerDoc?.cands)) {
          const wanted = role === 'callee'
            ? (appliedOfferRef.current || '')
            : (answerSessionRef.current || '')
          for (const c of peerDoc.cands) {
            const offer = c?.candidate
            if (!offer) continue
            if (!candidateMatches(c, wanted)) continue
            const key = `${offer}|${c.sdpMid}|${c.sdpMLineIndex}`
            if (appliedCandsRef.current.has(key)) continue
            appliedCandsRef.current.add(key)
            try {
              await pc.addIceCandidate(c)
            } catch { /* a stale candidate is harmless */ }
          }
        }
      } catch {
        if (!cancelled) setProgress('failed')
      }
    })()

    return () => { cancelled = true }
  }, [enabled, role, offerSdp, offerSession, answerSdp, answerSession, answerForOffer, candsLen, peerDoc, saveMine])

  // ── a connection that never comes up is reported, not hidden ────────────────
  useEffect(() => {
    if (!enabled || !callId) return undefined
    const id = setTimeout(() => {
      const st = pcRef.current?.connectionState
      if (st !== 'connected') setProgress('failed')
    }, CONNECT_TIMEOUT_MS)
    return () => clearTimeout(id)
  }, [enabled, callId, pcVersion])

  return { remoteStream, progress, peerDocId: myDocId }
}
