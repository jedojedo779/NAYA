import React, { useEffect, useRef, useState } from 'react'
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate, NavLink } from 'react-router-dom'
import { Home as HomeIcon, Compass, MessageCircle, Wallet as WalletIcon, User, Phone, Bell, Settings as SettingsIcon, PhoneCall, LogOut, Languages, ShieldCheck } from 'lucide-react'
import { auth } from './lib/auth'
import { db } from './lib/db'
import { useLiveShared } from './lib/useLive'
import { LangProvider, useLang } from './hooks/i18n'
import { getMyProfile, C } from './hooks/data'
import { useSuspendedIds, isSuspended } from './hooks/suspension'
import { flushWallRetries } from './hooks/giftWall'
import { Logo, Avatar, Loading, Spinner } from './components/ui'
import IncomingCallBanner from './components/IncomingCallBanner'
import Landing from './pages/Landing'
import ProfileSetup from './pages/ProfileSetup'
import HomePage from './pages/Home'
import Discover from './pages/Discover'
import UserProfile from './pages/UserProfile'
import Messages from './pages/Messages'
import Chat from './pages/Chat'
import Calls from './pages/Calls'
import WalletPage from './pages/Wallet'
import Notifications from './pages/Notifications'
import SettingsPage from './pages/Settings'
import Host from './pages/Host'
import Admin from './pages/admin/Admin'

function useAuthUser() {
  const [user, setUser] = useState(auth.getCurrentUser())
  useEffect(() => {
    setUser(auth.getCurrentUser())
    const unsub = auth.onAuthChange((u) => setUser(u))
    return () => { try { unsub && unsub() } catch { /* noop */ } }
  }, [])
  return user
}

function LangButton({ compact = false }) {
  const { lang, setLang, t } = useLang()
  return (
    <button
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      className="inline-flex items-center gap-1.5 rounded-xl naya-soft px-3 py-2 text-xs font-bold text-violet-100 hover:bg-violet-500/20 min-h-[40px]"
      title={t('language')}
    >
      <Languages size={14} />
      {compact ? (lang === 'ar' ? 'EN' : 'ع') : (lang === 'ar' ? t('english') : t('arabic'))}
    </button>
  )
}

const NAV = [
  { to: '/', key: 'navHome', icon: HomeIcon, end: true },
  { to: '/discover', key: 'navDiscover', icon: Compass },
  { to: '/messages', key: 'navMessages', icon: MessageCircle },
  { to: '/calls', key: 'navCalls', icon: Phone },
  { to: '/wallet', key: 'navWallet', icon: WalletIcon },
]
const NAV_MORE = [
  { to: '/notifications', key: 'navNotifications', icon: Bell },
  { to: '/host', key: 'navHost', icon: PhoneCall },
  { to: '/settings', key: 'navSettings', icon: SettingsIcon },
  { to: '/me', key: 'navProfile', icon: User },
]

function ScrollReset({ scrollRef }) {
  const { pathname } = useLocation()
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0 }, [pathname, scrollRef])
  return null
}

function AppShell({ profile, user }) {
  const { t, lang } = useLang()
  const scrollRef = React.useRef(null)
  const navigate = useNavigate()
  const location = useLocation()
  const isChat = location.pathname.startsWith('/messages/')
  const isOwner = auth.isAppOwner()
  const { data: notifications } = useLiveShared(C.notifications, { limit: 100, order: '-createdAt' })
  const [newMessageNotice, setNewMessageNotice] = useState(null)
  const seenNotificationIds = useRef(new Set())

  useEffect(() => {
    const mine = (notifications || []).filter((n) => n.userId === user?.id)
    if (!seenNotificationIds.current.size) {
      mine.forEach((n) => seenNotificationIds.current.add(n.id))
      return
    }
    const fresh = mine.filter((n) => n.type === 'message' && !seenNotificationIds.current.has(n.id))
    mine.forEach((n) => seenNotificationIds.current.add(n.id))
    if (fresh.length) setNewMessageNotice(fresh.sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0])
  }, [notifications, user?.id])

  return (
    <div className="h-full flex bg-[rgb(var(--color-bg))]">
      {/* a ringing video call is visible from every screen, not just /calls */}
      <IncomingCallBanner />
      {newMessageNotice ? (
        <button
          onClick={() => { const link = newMessageNotice.link; setNewMessageNotice(null); if (link) navigate(link) }}
          className="fixed top-3 end-3 z-[55] max-w-[min(92vw,380px)] rounded-2xl border border-violet-400/30 bg-[#171028]/95 backdrop-blur-xl px-4 py-3 text-start shadow-2xl naya-rise"
        >
          <span className="block text-xs font-bold text-violet-100">{lang === 'ar' ? newMessageNotice.titleAr : newMessageNotice.titleEn}</span>
          <span className="block text-[11px] text-violet-200/70 mt-1 line-clamp-2">{lang === 'ar' ? newMessageNotice.bodyAr : newMessageNotice.bodyEn}</span>
        </button>
      ) : null}
      {/* desktop sidebar */}
      <aside className="hidden md:flex md:w-60 shrink-0 flex-col border-e border-violet-500/10 bg-[#0b0817]/80 p-4 gap-1">
        <button onClick={() => navigate('/')} className="flex items-center gap-2.5 px-2 py-3 mb-2">
          <Logo size={38} />
          <div className="text-start">
            <p className="font-display font-extrabold text-white leading-none tracking-wide">NAYA</p>
            <p className="text-[10px] tracking-[0.18em] text-violet-300/60 mt-1">{t('tagline')}</p>
          </div>
        </button>
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-violet-500/15 text-white' : 'text-violet-200/60 hover:text-white hover:bg-white/5'}`}
          >
            <n.icon size={18} />{t(n.key)}
          </NavLink>
        ))}
        <div className="my-2 h-px bg-violet-500/10" />
        {NAV_MORE.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-violet-500/15 text-white' : 'text-violet-200/60 hover:text-white hover:bg-white/5'}`}
          >
            <n.icon size={18} />{t(n.key)}
          </NavLink>
        ))}
        {isOwner && (
          <NavLink to="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-400/10">
            <ShieldCheck size={18} />{t('navAdmin')}
          </NavLink>
        )}
        <div className="mt-auto pt-3">
          <button
            onClick={() => navigate('/me')}
            className="w-full flex items-center gap-3 rounded-2xl naya-soft px-3 py-2.5 text-start"
          >
            <Avatar src={profile?.avatarUrl} name={profile?.displayName} size={34} zoomable={false} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{profile?.displayName}</p>
              <p className="text-[11px] text-violet-300/60 truncate">@{profile?.username}</p>
            </div>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="shrink-0 border-b border-violet-500/10 bg-[#0b0817]/85 backdrop-blur-xl pt-[env(safe-area-inset-top,0px)]">
          <div className="w-full px-4 md:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 md:hidden">
              <Logo size={32} />
              <span className="font-display font-extrabold tracking-wide text-white">NAYA</span>
            </div>
            <div className="hidden md:block text-sm text-violet-200/50">
              {t('welcome')}, <span className="text-white font-semibold">{profile?.displayName}</span>
            </div>
            <div className="flex items-center gap-2">
              <LangButton compact />
              <button
                onClick={() => navigate('/notifications')}
                className="w-10 h-10 rounded-xl naya-soft grid place-items-center text-violet-100 hover:bg-violet-500/20"
                aria-label={t('notificationsTitle')}
              >
                <Bell size={17} />
              </button>
              <button onClick={() => navigate('/me')} className="md:hidden">
                <Avatar src={profile?.avatarUrl} name={profile?.displayName} size={36} zoomable={false} />
              </button>
              <button
                onClick={() => auth.signOut()}
                className="hidden md:grid w-10 h-10 rounded-xl naya-soft place-items-center text-violet-200/70 hover:bg-rose-500/15 hover:text-rose-300"
                title={t('signOut')}
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>

        <main ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          <ScrollReset scrollRef={scrollRef} />
          <div className={`mx-auto w-full px-4 md:px-8 py-5 ${isChat ? 'max-w-4xl' : 'max-w-6xl'} ${isChat ? 'pb-4' : 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:pb-10'}`}>
            <Routes>
              <Route path="/" element={<HomePage profile={profile} />} />
              <Route path="/discover" element={<Discover profile={profile} />} />
              <Route path="/u/:userId" element={<UserProfile profile={profile} />} />
              <Route path="/me" element={<UserProfile profile={profile} self />} />
              <Route path="/messages" element={<Messages profile={profile} />} />
              <Route path="/messages/:channelId" element={<Chat profile={profile} />} />
              <Route path="/calls" element={<Calls profile={profile} />} />
              <Route path="/wallet" element={<WalletPage profile={profile} />} />
              <Route path="/notifications" element={<Notifications profile={profile} />} />
              <Route path="/settings" element={<SettingsPage profile={profile} />} />
              <Route path="/host" element={<Host profile={profile} />} />
              <Route path="/admin/*" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>

        {!isChat && (
          <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-violet-500/15 bg-[#0b0817]/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="flex items-stretch justify-around px-1">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) => `flex-1 flex flex-col items-center gap-1 py-2.5 min-h-[56px] justify-center ${isActive ? 'text-violet-300' : 'text-violet-200/45'}`}
                >
                  <n.icon size={21} />
                  <span className="text-[10px] font-semibold">{t(n.key)}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}

function Root() {
  const user = useAuthUser()
  const [profile, setProfile] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | setup
  const { t } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  // a disabled account is blocked here, from either place the state is stored
  const suspendedIds = useSuspendedIds()

  useEffect(() => {
    let alive = true
    if (!user) { setState('ready'); setProfile(null); return }
    setState('loading')
    getMyProfile()
      .then((p) => {
        if (!alive) return
        if (p && p.username) { setProfile(p); setState('ready') }
        else { setProfile(p); setState('setup') }
      })
      .catch(() => { if (alive) { setProfile(null); setState('setup') } })
    return () => { alive = false }
  }, [user?.id])

  // an avatar / profile change made anywhere refreshes the shell (header, sidebar)
  useEffect(() => {
    const onChanged = () => {
      getMyProfile()
        .then((p) => { if (p) setProfile(p) })
        .catch(() => {})
    }
    window.addEventListener('naya:profile-changed', onChanged)
    return () => window.removeEventListener('naya:profile-changed', onChanged)
  }, [])

  // my own row stays live: an admin disabling this account, or a photo changed on
  // another device, applies at once — no reload, no polling
  useEffect(() => {
    if (!user?.id) return undefined
    const off = db.subscribeShared(C.profiles, (event) => {
      const row = event?.data
      if (!row || event.type === 'DELETE' || row.id !== user.id) return
      setProfile((prev) => (prev ? { ...prev, ...row } : prev))
    })
    return () => { try { off && off() } catch { /* noop */ } }
  }, [user?.id])

  // a wall publish that failed at send time (dead network) is retried here. The queue
  // is only a hint: the recipient's own profile visit reconciles the wall from the
  // private gift record anyway, so a gift is never lost and never published twice.
  useEffect(() => {
    if (!user?.id) return undefined
    let stopped = false
    const run = () => { if (!stopped) flushWallRetries().catch(() => {}) }
    run()
    window.addEventListener('online', run)
    return () => { stopped = true; window.removeEventListener('online', run) }
  }, [user?.id])

  const isOwner = auth.isAppOwner()
  useEffect(() => {
    if (isOwner && location.pathname !== '/admin') {
      navigate('/admin', { replace: true })
    }
  }, [isOwner, location.pathname, navigate])

  if (!user) return <Landing />
  if (state === 'loading') {
    return (
      <div className="h-full grid place-items-center">
        <div className="flex flex-col items-center gap-4">
          <Logo size={64} className="naya-float" />
          <Loading label={t('loading')} />
        </div>
      </div>
    )
  }
  if (profile && isSuspended(profile, suspendedIds)) {
    return (
      <div className="h-full grid place-items-center px-6">
        <div className="naya-card p-7 max-w-sm text-center">
          <Logo size={54} className="mx-auto" />
          <h1 className="font-display text-lg font-extrabold text-white mt-4">{t('suspend')}</h1>
          <p className="text-xs text-violet-200/60 mt-2 leading-relaxed">{t('supportText')}</p>
          <button
            onClick={() => auth.signOut()}
            className="mt-4 w-full rounded-xl naya-soft py-2.5 text-xs font-bold text-violet-100"
          >
            {t('signOut')}
          </button>
        </div>
      </div>
    )
  }

  if (state === 'setup') {
    return <ProfileSetup existing={profile} onDone={(p) => { setProfile(p); setState('ready') }} />
  }

  if (isOwner && location.pathname.startsWith('/admin')) {
    return <Admin profile={profile} />
  }

  return <AppShell profile={profile} user={user} />
}

export default function App() {
  return (
    <LangProvider>
      <HashRouter>
        <Root />
      </HashRouter>
    </LangProvider>
  )
}
