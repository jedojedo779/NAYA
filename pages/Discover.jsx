import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, SlidersHorizontal, MessageCircle, Video, MapPin, Compass, X } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { messaging } from '../lib/messaging'
import { C, COUNTRIES } from '../hooks/data'
import { useOnlineIds } from '../hooks/presence'
import { useSuspendedIds, isSuspended } from '../hooks/suspension'
import { Avatar, Card, Empty, Input, Loading, Toast } from '../components/ui'

export default function Discover({ profile }) {
  const { t } = useLang()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [country, setCountry] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [onlyOnline, setOnlyOnline] = useState(false)
  const [toast, setToast] = useState('')
  const [busyId, setBusyId] = useState('')

  const { data: profiles, loading } = useLiveShared(C.profiles, { limit: 500 })
  const { data: callProfiles } = useLiveShared(C.hostProfiles, { limit: 200 })
  const { data: callStatus } = useLiveShared(C.hostStatus, { limit: 200 })
  const suspendedIds = useSuspendedIds()
  // live presence: who actually has the app open right now
  const onlineIds = useOnlineIds(profile)

  // accounts approved to receive calls — shown as ordinary profiles, with a simple availability dot
  const callMap = useMemo(() => {
    const avail = new Map((callStatus || []).map((s) => [s.hostId, !!s.available]))
    return new Map((callProfiles || []).map((h) => [h.id, { ...h, available: !h.suspended && (avail.has(h.id) ? avail.get(h.id) : !!h.available) }]))
  }, [callProfiles, callStatus])

  const list = useMemo(() => {
    let rows = (profiles || []).filter((p) => p.id !== profile?.id && !isSuspended(p, suspendedIds))
    if (country) rows = rows.filter((p) => p.country === country)
    if (onlyOnline) rows = rows.filter((p) => onlineIds.has(p.id))
    if (onlyAvailable) rows = rows.filter((p) => callMap.get(p.id)?.available)
    const needle = q.trim().toLowerCase()
    if (needle) {
      rows = rows.filter((p) =>
        String(p.displayName || '').toLowerCase().includes(needle) ||
        String(p.username || '').toLowerCase().includes(needle) ||
        String(p.bio || '').toLowerCase().includes(needle))
    }
    return [...rows].sort((a, b) => {
      const score = (p) => (onlineIds.has(p.id) ? 4 : 0) + (callMap.get(p.id)?.available ? 2 : callMap.has(p.id) ? 1 : 0)
      return score(b) - score(a)
    })
  }, [profiles, callMap, q, country, onlyAvailable, onlyOnline, onlineIds, profile?.id])

  const openChat = async (id) => {
    setBusyId(id)
    try {
      const ch = await messaging.createDM(id)
      navigate(`/messages/${ch.id}`)
    } catch { setToast(t('error')) } finally { setBusyId('') }
  }

  const startCallFlow = (id, type) => navigate(`/u/${id}`, { state: { call: type } })

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-end gap-3 justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white flex items-center gap-2">
            <Compass size={20} className="text-violet-300" /> {t('discoverTitle')}
          </h1>
          <p className="text-xs text-violet-200/50 mt-1 max-w-lg">{t('browseSub')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setOnlyOnline((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition min-h-[42px] ${onlyOnline ? 'naya-btn text-white' : 'naya-soft text-violet-200'}`}
            aria-pressed={onlyOnline}
          >
            <span className={`w-2 h-2 rounded-full ${onlyOnline ? 'bg-white' : 'bg-emerald-400'}`} />
            {t('filterOnline')}
          </button>
          <button
            onClick={() => setOnlyAvailable((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition min-h-[42px] ${onlyAvailable ? 'naya-btn text-white' : 'naya-soft text-violet-200'}`}
            aria-pressed={onlyAvailable}
          >
            <span className={`w-2 h-2 rounded-full ${onlyAvailable ? 'bg-white' : 'bg-violet-300'}`} />
            {t('filterAvailability')}
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_240px] gap-3">
        <div className="relative">
          <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-4 text-violet-300/50" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} className="ps-11 pe-11" />
          {q ? (
            <button
              onClick={() => setQ('')}
              aria-label={t('clearSearch')}
              className="absolute top-1/2 -translate-y-1/2 end-2 w-8 h-8 rounded-lg grid place-items-center text-violet-300/60 hover:text-white hover:bg-violet-500/15"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>
        <div className="relative">
          <SlidersHorizontal size={15} className="absolute top-1/2 -translate-y-1/2 start-4 text-violet-300/50 pointer-events-none" />
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full rounded-2xl bg-[#120d22] border border-violet-500/20 ps-11 pe-4 py-3 text-sm text-white outline-none focus:border-violet-400/60 appearance-none min-h-[46px]"
          >
            <option value="">{t('all')} — {t('country')}</option>
            {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      {loading ? <Loading label={t('loading')} /> : list.length === 0 ? (
        <Card><Empty icon={Search} title={t('noResults')} /></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((p, i) => {
            const service = callMap.get(p.id)
            const canCall = !!service
            const online = onlineIds.has(p.id)
            return (
              <div
                key={p.id}
                className="naya-card p-4 transition hover:border-violet-400/40 naya-rise"
                style={{ animationDelay: `${Math.min(i * 40, 400)}ms` }}
              >
                <button onClick={() => navigate(`/u/${p.id}`)} className="w-full flex items-center gap-3 text-start">
                  <div className="relative">
                    <Avatar src={p.avatarUrl} name={p.displayName} size={48} ring={canCall && service.available} />
                    {online ? <span className="absolute bottom-0 end-0 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#0c0818]" /> : null}
                    {!online && service?.available ? <span className="absolute bottom-0 end-0 w-3 h-3 rounded-full bg-amber-300 border-2 border-[#0c0818]" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">{p.displayName}</p>
                    <p className="text-[11px] text-violet-300/60 truncate" dir="ltr">@{p.username}</p>
                    <p className={`mt-0.5 inline-flex items-center gap-1.5 text-[10px] font-semibold ${online ? 'text-emerald-300' : 'text-violet-300/35'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${online ? 'bg-emerald-400' : 'bg-violet-400/30'}`} />
                      {online ? t('onlineNow') : t('offline')}
                    </p>
                  </div>
                </button>

                {p.bio ? <p className="mt-2.5 text-[11px] text-violet-200/50 line-clamp-2 leading-relaxed">{p.bio}</p> : null}

                <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-violet-300/50 truncate"><MapPin size={11} /> {p.country || '—'}</span>
                  {canCall ? (
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${service.available ? 'text-emerald-300' : 'text-violet-300/50'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${service.available ? 'bg-emerald-400' : 'bg-violet-400/40'}`} />
                      {service.available ? t('availableForCalls') : t('busy')}
                    </span>
                  ) : (
                    <span className="text-violet-300/30">{t('notAvailableForCalls')}</span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <button
                    onClick={() => openChat(p.id)}
                    disabled={busyId === p.id}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl naya-soft py-2.5 text-[11px] font-bold text-violet-100 min-h-[38px] hover:bg-violet-500/20"
                  >
                    <MessageCircle size={13} /> {t('message')}
                  </button>
                  <button
                    onClick={() => canCall && service.available && startCallFlow(p.id, 'video')}
                    disabled={!canCall || !service.available}
                    title={!canCall ? t('callNotEligible') : service?.available ? t('videoCall') : t('notAvailableForCalls')}
                    className="w-10 h-10 rounded-xl naya-soft grid place-items-center text-violet-100 hover:bg-violet-500/20 disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Video size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Toast message={toast} />
    </div>
  )
}
