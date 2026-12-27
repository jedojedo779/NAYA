import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Gift, Phone, Wallet, Crown, ShieldAlert, CheckCheck } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { auth } from '../lib/auth'
import { C, fmtDate, fmtTime, markNotificationRead, markAllNotificationsRead } from '../hooks/data'
import { Card, Empty, Loading, Btn, Badge } from '../components/ui'

const ICONS = { call: Phone, gift: Gift, topup: Wallet, earning: Crown, security: ShieldAlert }

export default function Notifications() {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const me = auth.getCurrentUser()
  const { data: rows, loading } = useLiveShared(C.notifications, { limit: 200, order: '-createdAt' })

  const list = useMemo(() => (rows || []).filter((n) => n.userId === me?.id), [rows, me?.id])
  const unread = list.filter((n) => !n.read).length

  const open = async (n) => {
    if (!n.read) { try { await markNotificationRead(n.id) } catch { /* ignore */ } }
    if (n.link) navigate(n.link)
  }

  const markAll = async () => {
    // one batched write for the whole inbox instead of a call per notification
    const ids = list.filter((n) => !n.read).map((n) => n.id)
    try { await markAllNotificationsRead(ids) } catch { /* the live list still shows them */ }
  }

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold text-white flex items-center gap-2">
          {t('notificationsTitle')}
          {unread ? <Badge tone="rose">{unread}</Badge> : null}
        </h1>
        {unread ? <Btn variant="soft" onClick={markAll}><CheckCheck size={15} /> {t('markAllRead')}</Btn> : null}
      </div>

      {loading ? <Loading label={t('loading')} /> : list.length === 0 ? (
        <Card><Empty icon={Bell} title={t('noNotifications')} /></Card>
      ) : (
        <div className="space-y-2">
          {list.map((n) => {
            const Icon = ICONS[n.type] || Bell
            const title = lang === 'ar' ? n.titleAr : n.titleEn
            const body = lang === 'ar' ? n.bodyAr : n.bodyEn
            return (
              <button
                key={n.id}
                onClick={() => open(n)}
                className={`w-full naya-card p-3.5 flex items-start gap-3 text-start transition hover:border-violet-400/40 ${n.read ? 'opacity-65' : ''}`}
              >
                <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0">
                  <Icon size={15} className="text-violet-300" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{title}</span>
                    {!n.read ? <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" /> : null}
                  </span>
                  <span className="block text-[11px] text-violet-200/60 mt-0.5 leading-relaxed">{body}</span>
                </span>
                <span className="text-[10px] text-violet-300/40 shrink-0 text-end">
                  {fmtDate(n.createdAt, lang)}<br />{fmtTime(n.createdAt, lang)}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
