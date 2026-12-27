import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircle, Phone, Wallet as WalletIcon, Compass, Gift, ArrowRight, Sparkles, Star, Video } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { C, getWallet, loadSettings, DEFAULT_GIFTS } from '../hooks/data'
import { useSuspendedIds, isSuspended } from '../hooks/suspension'
import { auth } from '../lib/auth'
import { Avatar, Card, Btn, Coin, Loading } from '../components/ui'

export default function HomePage({ profile }) {
  const { t, lang } = useLang()
  const navigate = useNavigate()
  const me = auth.getCurrentUser()
  const [wallet, setWallet] = useState({ balance: 0, earnings: 0 })
  const [settings, setSettings] = useState(null)
  const { data: profiles, loading } = useLiveShared(C.profiles, { limit: 200 })
  const { data: callProfiles } = useLiveShared(C.hostProfiles, { limit: 100 })
  const { data: callStatus } = useLiveShared(C.hostStatus, { limit: 200 })
  const { data: giftRows } = useLiveShared(C.gifts, { limit: 50 })
  // the balance tile stays live: a top-up approval or a gift sent elsewhere shows here
  const { data: walletRows } = useLiveShared(C.wallets, { limit: 20 })
  const suspendedIds = useSuspendedIds()
  useEffect(() => {
    if (!me) return
    getWallet(me.id).then(setWallet).catch(() => {})
    loadSettings().then(setSettings).catch(() => {})
  }, [me?.id])
  useEffect(() => {
    const row = (walletRows || []).find((r) => r.id === me?.id)
    if (row) setWallet({ balance: Number(row.balance || 0), earnings: Number(row.earnings || 0) })
  }, [walletRows, me?.id])

  const availMap = new Map((callStatus || []).map((s) => [s.hostId, !!s.available]))
  const callMap = new Map((callProfiles || []).map((h) => [
    h.id,
    { ...h, available: !h.suspended && (availMap.has(h.id) ? availMap.get(h.id) : !!h.available) },
  ]))
  const others = (profiles || []).filter((p) => p.id !== profile?.id && !isSuspended(p, suspendedIds))
  const available = others.filter((p) => callMap.get(p.id)?.available)
  const gifts = ((giftRows && giftRows.length ? giftRows : DEFAULT_GIFTS)).filter((g) => !g.hidden).slice(0, 6)

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden naya-card p-5 md:p-7 naya-rise">
        <div className="pointer-events-none absolute -top-24 end-0 w-72 h-72 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-5 justify-between">
          <div className="flex items-center gap-4">
            <Avatar src={profile?.avatarUrl} name={profile?.displayName} size={64} ring />
            <div>
              <p className="text-xs text-violet-200/50">{t('welcome')}</p>
              <h1 className="font-display text-2xl md:text-3xl font-extrabold text-white leading-tight">{profile?.displayName}</h1>
              <p className="text-xs text-violet-300/60 mt-0.5" dir="ltr">@{profile?.username}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl naya-soft px-4 py-3">
            <div>
              <p className="text-[11px] text-violet-200/60">{t('yourBalance')}</p>
              <p className="font-display font-extrabold text-xl text-white flex items-center gap-1.5 mt-0.5">
                <Coin value={wallet.balance} />
              </p>
            </div>
            <Btn onClick={() => navigate('/wallet')} className="!min-h-[40px] !px-3.5 !text-xs">{t('topUp')}</Btn>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: MessageCircle, label: t('navMessages'), to: '/messages' },
          { icon: Phone, label: t('navCalls'), to: '/calls' },
          { icon: WalletIcon, label: t('navWallet'), to: '/wallet' },
          { icon: Compass, label: t('navDiscover'), to: '/discover' },
        ].map((q, i) => (
          <button
            key={q.label}
            onClick={() => navigate(q.to)}
            className="naya-card p-4 flex items-center gap-3 text-start transition hover:border-violet-400/40 hover:-translate-y-0.5 naya-rise"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/30 to-fuchsia-500/20 grid place-items-center shrink-0">
              <q.icon size={18} className="text-violet-200" />
            </span>
            <span className="text-sm font-semibold text-white">{q.label}</span>
          </button>
        ))}
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-white flex items-center gap-2">
            <Sparkles size={16} className="text-amber-300" /> {t('activeHosts')}
          </h2>
          <button onClick={() => navigate('/discover')} className="text-xs font-semibold text-violet-300 flex items-center gap-1">
            {t('seeAll')} <ArrowRight size={13} className={lang === 'ar' ? 'rotate-180' : ''} />
          </button>
        </div>
        {loading ? <Loading /> : available.length === 0 ? (
          <Card><p className="text-sm text-violet-200/50">{t('noHostsYet')}</p></Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {available.slice(0, 6).map((p) => (
              <AvailableCard key={p.id} person={p} service={callMap.get(p.id)} onOpen={() => navigate(`/u/${p.id}`)} />
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-white">{t('suggested')}</h2>
          <button onClick={() => navigate('/discover')} className="text-xs font-semibold text-violet-300 flex items-center gap-1">
            {t('seeAll')} <ArrowRight size={13} className={lang === 'ar' ? 'rotate-180' : ''} />
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {others.slice(0, 9).map((p) => (
            <PersonCard key={p.id} person={p} onOpen={() => navigate(`/u/${p.id}`)} />
          ))}
          {others.length === 0 && !loading ? (
            <Card className="sm:col-span-2 lg:col-span-3">
              <p className="text-sm text-violet-200/50">{t('noResults')}</p>
            </Card>
          ) : null}
        </div>
      </section>

      <section>
        <h2 className="font-display font-bold text-white mb-3 flex items-center gap-2">
          <Gift size={16} className="text-fuchsia-300" /> {t('giftShop')}
        </h2>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {gifts.map((g) => (
            <button
              key={g.id}
              onClick={() => navigate('/wallet')}
              className="naya-card p-3 min-w-[104px] text-center shrink-0 transition hover:border-violet-400/50 hover:-translate-y-0.5"
            >
              {g.image ? (
                <img src={g.image} alt="" className="w-9 h-9 object-contain mx-auto mb-1" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <div className="text-3xl leading-none mb-1.5">{g.icon}</div>
              )}
              <p className="text-xs font-semibold text-white truncate">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
              <div className="mt-1 flex justify-center"><Coin value={g.price} className="text-[11px] text-amber-200" /></div>
            </button>
          ))}
        </div>
      </section>

      {settings ? (
        <p className="text-center text-[11px] text-violet-200/30 pt-2">
          {t('videoCall')}: {settings.videoRate} {t('coins')}/{t('minutes')}
        </p>
      ) : null}
    </div>
  )
}

function AvailableCard({ person, service, onOpen }) {
  const { t } = useLang()
  return (
    <button onClick={onOpen} className="naya-card p-4 text-start transition hover:border-violet-400/40 hover:-translate-y-0.5">
      <div className="flex items-center gap-3">
        <div className="relative">
          <Avatar src={person.avatarUrl} name={person.displayName} size={46} ring />
          <span className="absolute bottom-0 end-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0c0818]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{person.displayName}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-[11px] font-semibold text-emerald-300">{t('availableForCalls')}</span>
            {service?.rating ? <span className="text-[11px] text-amber-200 flex items-center gap-0.5"><Star size={10} />{service.rating}</span> : null}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end text-[11px] text-violet-200/60">
        <span className="flex items-center gap-1"><Video size={11} /> {service?.priceVideo || 0} C / {t('minuteShort')}</span>
      </div>
    </button>
  )
}

function PersonCard({ person, onOpen }) {
  const { t } = useLang()
  return (
    <button onClick={onOpen} className="naya-card p-4 text-start transition hover:border-violet-400/40 hover:-translate-y-0.5">
      <div className="flex items-center gap-3">
        <Avatar src={person.avatarUrl} name={person.displayName} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">{person.displayName}</p>
          <p className="text-[11px] text-violet-300/60 truncate" dir="ltr">@{person.username}</p>
        </div>
      </div>
      {person.bio ? <p className="mt-2.5 text-[11px] text-violet-200/50 line-clamp-2">{person.bio}</p> : null}
      <p className="mt-2 text-[11px] text-violet-300/50">{person.country || t('none')}</p>
    </button>
  )
}
