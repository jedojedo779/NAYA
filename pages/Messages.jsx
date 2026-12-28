import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { messaging } from '../lib/messaging'
import { useLiveShared } from '../lib/useLive'
import { C, fmtTime } from '../hooks/data'
import { useSuspendedIds, isSuspended } from '../hooks/suspension'
import { useOnlineIds } from '../hooks/presence'
import { useMyReads } from '../hooks/reads'
import { messageBody, parseGiftMessage, giftLabel } from '../hooks/giftMessage'
import { auth } from '../lib/auth'
import { Avatar, Card, Empty, Loading, Modal, Input, Btn } from '../components/ui'

export default function Messages() {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const me = auth.getCurrentUser()
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(true)
  const [newOpen, setNewOpen] = useState(false)
  const [q, setQ] = useState('')
  const { data: profiles } = useLiveShared(C.profiles, { limit: 300 })
  const { data: notificationRows } = useLiveShared(C.notifications, { limit: 100, order: '-createdAt' })
  const suspendedIds = useSuspendedIds()
  const onlineIds = useOnlineIds(me)
  const myReads = useMyReads(me?.id)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const ch = await messaging.getChannels()
        if (alive) setChannels(ch || [])
      } catch { if (alive) setChannels([]) }
      finally { if (alive) setLoading(false) }
    }
    load()
    return () => { alive = false }
  }, [notificationRows?.length])

  const start = async (userId) => {
    try {
      const ch = await messaging.createDM(userId)
      setNewOpen(false)
      navigate(`/messages/${ch.id}`)
    } catch { /* ignore */ }
  }

  const others = (profiles || []).filter((p) => p.id !== me?.id && !isSuspended(p, suspendedIds))
  const filtered = q.trim()
    ? others.filter((p) => `${p.displayName} ${p.username}`.toLowerCase().includes(q.trim().toLowerCase()))
    : others.slice(0, 20)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold text-white">{t('messagesTitle')}</h1>
        <Btn onClick={() => setNewOpen(true)}><Plus size={16} /> {t('startChat')}</Btn>
      </div>

      {loading ? <Loading label={t('loading')} /> : channels.length === 0 ? (
        <Card>
          <Empty
            icon={MessageCircle}
            title={t('noMessages')}
            sub={t('noMessagesSub')}
            action={<Btn className="mt-2" onClick={() => setNewOpen(true)}>{t('startChat')}</Btn>}
          />
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-2.5">
          {channels.map((ch) => {
            const other = ch.otherUser || {}
            const name = ch.name || other.displayName || t('conversation')
            const online = !!other.id && onlineIds.has(other.id)
            const lastAt = ch.lastMessage?.createdAt || ''
            const seenAt = myReads.get(ch.id) || ''
            const unread = !!lastAt && ch.lastMessage?.senderId !== me?.id && (!seenAt || new Date(lastAt).getTime() > new Date(seenAt).getTime())
            return (
              <button
                key={ch.id}
                onClick={() => navigate(`/messages/${ch.id}`)}
                className="naya-card p-3.5 flex items-center gap-3 text-start transition hover:border-violet-400/40"
              >
                <div className="relative shrink-0">
                  <Avatar src={other.avatarUrl} name={name} size={44} />
                  {online ? <span className="absolute bottom-0 end-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0c0818]" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={`text-sm truncate ${unread ? 'font-extrabold text-white' : 'font-bold text-white'}`}>{name}</p>
                    {online ? <span className="text-[9px] font-bold text-emerald-300 shrink-0">{t('onlineNow')}</span> : null}
                  </div>
                  <p className={`text-[11px] truncate ${unread ? 'text-violet-100/80 font-semibold' : 'text-violet-200/50'}`}>
                    {(() => {
                      const body = messageBody(ch.lastMessage)
                      const gift = parseGiftMessage(body.text)
                      if (gift) return `🎁 ${giftLabel(gift, lang)}`
                      return body.text || (body.image || ch.lastMessage?.type === 'image' ? '🖼' : t('conversation'))
                    })()}
                  </p>
                </div>
                <span className="text-[10px] text-violet-300/40 shrink-0 flex flex-col items-end gap-1">
                  {fmtTime(ch.lastMessage?.createdAt || ch.updatedAt, lang)}
                  {unread ? <span className="w-2 h-2 rounded-full bg-rose-400" title={t('unreadLabel')} /> : null}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title={t('startChat')}>
        <div className="relative mb-3">
          <Search size={15} className="absolute top-1/2 -translate-y-1/2 start-4 text-violet-300/50" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} className="ps-11" />
        </div>
        <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => start(p.id)}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-violet-500/10"
            >
              <Avatar src={p.avatarUrl} name={p.displayName} size={38} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{p.displayName}</p>
                <p className="text-[11px] text-violet-300/60 truncate" dir="ltr">@{p.username}</p>
              </div>
            </button>
          ))}
          {filtered.length === 0 ? <p className="text-center text-sm text-violet-200/40 py-6">{t('noResults')}</p> : null}
        </div>
      </Modal>
    </div>
  )
}
