import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, Crown, Phone, Wallet as WalletIcon, CreditCard, ArrowUpRight,
  Gift, Flag, Settings as SettingsIcon, ScrollText, LogOut, ExternalLink, TrendingUp, Coins,
  Bell, LifeBuoy, Landmark, ShieldCheck, Database, UserCog, Package, Image,
} from 'lucide-react'
import { useLang } from '../../hooks/i18n'
import { db } from '../../lib/db'
import { auth } from '../../lib/auth'
import Chart from '../../components/Chart'
import { C, loadSettings, fmtDate } from '../../hooks/data'
import { Logo, Btn, Badge, Coin, Loading } from '../../components/ui'
import { myAccess, has, hasAny } from '../../hooks/adminTeam'
import {
  UsersSection, HostsSection, CallsSection, WalletSection, PaymentsSection,
  WithdrawalsSection, ReportsSection, NotifySection, SupportSection,
} from './AdminSections'
import { PackagesSection, PaymentMethodsSection, GiftsSection } from './FinanceAdmin'
import { AnalyticsSection } from './ReportsAdmin'
import TeamAdmin from './TeamAdmin'
import SettingsCenter from './SettingsCenter'
import SecurityAdmin from './SecurityAdmin'
import MigrationCenter from './MigrationCenter'
import HeroImagesAdmin from './HeroImagesAdmin'

// The owner's dashboard in the order the work actually happens, with the powers
// each entry needs. A section the caller cannot use is never rendered — the same
// list drives the desktop rail and the phone scroller.
const SECTIONS = [
  { key: 'dashboard', icon: LayoutDashboard, ar: 'الرئيسية', en: 'Overview' },
  { key: 'users', icon: Users, ar: 'المستخدمون', en: 'Users', need: ['users.view'] },
  { key: 'team', icon: UserCog, ar: 'المسؤولون والصلاحيات', en: 'Admins', ownerOnly: true },
  { key: 'hosts', icon: Crown, ar: 'المضيفون', en: 'Hosts', need: ['hosts.view', 'hosts.decide', 'hosts.suspend'] },
  { key: 'calls', icon: Phone, ar: 'المكالمات', en: 'Calls', need: ['wallet.reports', 'hosts.earnings', 'users.view'] },
  { key: 'reports', icon: Flag, ar: 'الدردشة والبلاغات', en: 'Chat and reports', need: ['content.reports', 'users.reports'] },
  { key: 'gifts', icon: Gift, ar: 'الهدايا', en: 'Gifts', need: ['gifts.view'] },
  { key: 'finance', icon: WalletIcon, ar: 'المحافظ والكوينز', en: 'Wallets and coins', need: ['wallet.view', 'wallet.packages'] },
  { key: 'methods', icon: Landmark, ar: 'وسائل الشحن', en: 'Payment rails', need: ['wallet.methods'] },
  { key: 'payments', icon: CreditCard, ar: 'طلبات الشحن', en: 'Top-up requests', need: ['wallet.reviewTopups', 'wallet.approveTopups'] },
  { key: 'withdrawals', icon: ArrowUpRight, ar: 'طلبات تحويل الأرباح', en: 'Earnings conversions', need: ['hosts.reviewWithdraw', 'hosts.approveWithdraw'] },
  { key: 'analytics', icon: TrendingUp, ar: 'التقارير', en: 'Reports', need: ['wallet.reports'] },
  { key: 'notify', icon: Bell, ar: 'الإشعارات', en: 'Notifications', need: ['settings.notifications'] },
  { key: 'support', icon: LifeBuoy, ar: 'الدعم', en: 'Support', need: ['content.support', 'users.support'] },
  { key: 'settings', icon: SettingsIcon, ar: 'الإعدادات العامة', en: 'Settings', need: ['settings.view'] },
  { key: 'hero', icon: Image, ar: 'صور الترحيب', en: 'Welcome gallery', ownerOnly: true },
  { key: 'security', icon: ShieldCheck, ar: 'الأمان وسجل الإدارة', en: 'Security and log', ownerOnly: true },
  { key: 'migration', icon: Database, ar: 'النسخ الاحتياطي والانتقال', en: 'Backup and migration', ownerOnly: true },
]

export default function Admin({ profile }) {
  const { t, lang, setLang } = useLang()
  const L = (ar, en) => (lang === 'ar' ? ar : en)
  const navigate = useNavigate()
  const owner = auth.isAppOwner()

  // Access is resolved once from the server record; until it answers, nothing is
  // shown as allowed (a flash of admin controls is worse than a moment of loading).
  const [access, setAccess] = useState(null)
  useEffect(() => { myAccess().then(setAccess).catch(() => setAccess({ owner: false, perms: [] })) }, [])

  const allowed = (s) => {
    if (!access) return false
    if (s.ownerOnly) return !!access.owner
    if (!s.need) return true
    return hasAny(access, s.need)
  }

  const visible = SECTIONS.filter(allowed)
  const [tab, setTab] = useState('dashboard')
  const active = visible.some((s) => s.key === tab) ? tab : (visible[0]?.key || 'dashboard')

  const openApp = () => {
    sessionStorage.setItem('naya-open-app', '1')
    navigate('/')
  }

  const NavBtn = ({ s, compact = false }) => {
    const on = active === s.key
    return (
      <button
        onClick={() => setTab(s.key)}
        className={
          compact
            ? `shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-semibold min-h-[34px] ${on ? 'bg-amber-400/20 text-amber-100' : 'bg-white/5 text-slate-400'}`
            : `w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium transition text-start min-h-[42px] ${on ? 'bg-amber-400/15 text-amber-100' : 'text-slate-400 hover:text-white hover:bg-white/5'}`
        }
      >
        <s.icon size={compact ? 12 : 16} /> {L(s.ar, s.en)}
      </button>
    )
  }

  return (
    <div className="h-full flex bg-[#070a14]">
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col border-e border-white/10 bg-[#0a0e1a] p-3.5">
        <div className="flex items-center gap-2.5 px-2 py-3 mb-2">
          <Logo size={34} />
          <div>
            <p className="font-display font-extrabold text-white leading-none tracking-wide text-sm">NAYA</p>
            <p className="text-[10px] tracking-[0.16em] text-amber-300/70 mt-1">{L('لوحة التحكم', 'ADMIN')}</p>
          </div>
        </div>
        <nav className="space-y-0.5 overflow-y-auto flex-1">
          {visible.map((s) => (
            <div key={s.key} className="relative">
              <NavBtn s={s} />
            </div>
          ))}
          {!access ? <p className="text-[11px] text-slate-500 px-3 py-2">{t('loading')}</p> : null}
        </nav>
        <div className="pt-3 space-y-1.5 border-t border-white/10">
          {access?.owner ? <Badge tone="gold">{L('المالك', 'Owner')}</Badge> : access ? <Badge tone="slate">{L('مساعد', 'Assistant')}</Badge> : null}
          <button onClick={openApp} className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] text-slate-400 hover:bg-white/5 hover:text-white min-h-[42px]">
            <ExternalLink size={15} /> {t('viewApp')}
          </button>
          <button onClick={() => { sessionStorage.removeItem('naya-open-app'); auth.signOut() }} className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 min-h-[42px]">
            <LogOut size={15} /> {t('signOut')}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="shrink-0 border-b border-white/10 bg-[#0a0e1a]/90 backdrop-blur pt-[env(safe-area-inset-top,0px)]">
          <div className="px-4 md:px-7 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Logo size={30} className="md:hidden" />
              <div className="min-w-0">
                <h1 className="font-display text-base md:text-lg font-extrabold text-white truncate">{t('adminTitle')}</h1>
                <p className="text-[10px] text-amber-300/60 truncate">
                  {L('نايا | لوحة تحكم المالك', 'NAYA | owner dashboard')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} className="rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 min-h-[38px]">
                {lang === 'ar' ? 'EN' : 'ع'}
              </button>
              <button onClick={openApp} className="rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 min-h-[38px] flex items-center gap-1.5">
                <ExternalLink size={13} /> <span className="hidden sm:inline">{t('viewApp')}</span>
              </button>
              <Badge tone={access?.owner ? 'gold' : 'slate'}>
                {access?.owner ? (profile?.displayName || t('youAreOwner')) : L('مساعد', 'Assistant')}
              </Badge>
            </div>
          </div>
          <div className="md:hidden flex gap-1 overflow-x-auto no-scrollbar px-3 pb-2">
            {visible.map((s) => <NavBtn key={s.key} s={s} compact />)}
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 md:px-7 py-5 pb-20">
            {!access ? <Loading label={t('loading')} /> : visible.length <= 1 && !access.owner ? (
              <div className="rounded-2xl bg-[#0f1220] border border-amber-400/25 p-6 text-center">
                <p className="text-sm text-amber-100">{L('لا تملك أي صلاحية إدارية حاليًا. اطلب من المالك منحك الصلاحيات.', 'You hold no admin powers right now. Ask the owner to grant them.')}</p>
              </div>
            ) : (
              <>
                {active === 'dashboard' ? <Dashboard onOpen={setTab} L={L} /> : null}
                {active === 'users' ? <UsersSection profile={profile} /> : null}
                {active === 'team' ? <TeamAdmin access={access} /> : null}
                {active === 'hosts' ? <HostsSection profile={profile} /> : null}
                {active === 'calls' ? <CallsSection /> : null}
                {active === 'reports' ? <ReportsSection profile={profile} /> : null}
                {active === 'gifts' ? <GiftsSection profile={profile} /> : null}
                {active === 'finance' ? <FinanceCenter profile={profile} access={access} L={L} /> : null}
                {active === 'methods' ? <PaymentMethodsSection profile={profile} /> : null}
                {active === 'payments' ? <PaymentsSection profile={profile} /> : null}
                {active === 'withdrawals' ? <WithdrawalsSection profile={profile} /> : null}
                {active === 'analytics' ? <AnalyticsSection /> : null}
                {active === 'notify' ? <NotifySection profile={profile} /> : null}
                {active === 'support' ? <SupportSection profile={profile} /> : null}
                {active === 'settings' ? <SettingsCenter access={access} /> : null}
                {active === 'hero' ? <HeroImagesAdmin /> : null}
                {active === 'security' ? <SecurityAdmin access={access} profile={profile} onNavigate={setTab} /> : null}
                {active === 'migration' ? <MigrationCenter access={access} /> : null}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

// Wallets, balances and coin packages are one financial centre with two views —
// they answer the same question ("what do coins cost and where do they sit?") and
// splitting them into separate menu entries made the owner hunt for each half.
function FinanceCenter({ profile, access, L }) {
  const [view, setView] = useState('wallets')
  const canPackages = access?.owner || (access?.perms || []).includes('wallet.packages')
  const tabs = [
    { k: 'wallets', ar: 'المحافظ والأرصدة', en: 'Wallets and balances' },
    ...(canPackages ? [{ k: 'packages', ar: 'الباقات والأسعار', en: 'Packages and prices' }] : []),
  ]
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5">
        {tabs.map((tb) => (
          <button
            key={tb.k}
            onClick={() => setView(tb.k)}
            className={`rounded-xl px-3 py-2 text-[11px] font-semibold min-h-[38px] flex items-center gap-1.5 ${view === tb.k ? 'bg-amber-400/20 text-amber-100' : 'bg-white/5 text-slate-400'}`}
          >
            {tb.k === 'packages' ? <Coins size={12} /> : <WalletIcon size={12} />} {L(tb.ar, tb.en)}
          </button>
        ))}
      </div>
      {view === 'packages' && canPackages ? <PackagesSection profile={profile} /> : <WalletSection />}
    </div>
  )
}

function Dashboard({ onOpen, L }) {
  const { t } = useLang()
  const [stats, setStats] = useState(null)
  // a failed read must say so instead of painting every tile as a zero
  const [statsErr, setStatsErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    const load = async () => {
      setStatsErr('')
      try {
        const [totalUsers, hostsCount, pendingHosts, totalCalls, coinsSold, commission, hostEarnings, pendingW] = await Promise.all([
          db.countShared(C.profiles),
          db.countShared(C.hostProfiles),
          db.countShared(C.hostApps, { status: 'pending' }),
          db.countShared(C.calls),
          db.sumShared(C.payments, 'price', { status: 'confirmed' }),
          db.sumShared(C.calls, 'platformFee'),
          db.sumShared(C.calls, 'hostEarnings'),
          db.countShared(C.withdrawals, { status: 'pending' }),
        ])
        const [giftsSent, giftCoins, pendingTopups, openReports, openSupport, confirmedCalls, missedCalls] = await Promise.all([
          db.countShared(C.giftTx),
          db.sumShared(C.giftTx, 'price'),
          db.countShared(C.payments, { status: 'pending' }),
          db.countShared(C.reports, { status: 'open' }),
          db.countShared(C.support, { status: 'open' }),
          db.countShared(C.calls, { status: 'completed' }),
          db.countShared(C.calls, { status: 'missed' }),
        ])
        const byMonth = await db.groupByShared(C.calls, { month: 'createdAt' }, { agg: 'sum', field: 'coinsSpent', limit: 12 })
        const s = await loadSettings()
        if (!alive) return
        setStats({
          totalUsers, hostsCount, pendingHosts, totalCalls, confirmedCalls, missedCalls,
          coinsSold: Number(coinsSold || 0), commission: Number(commission || 0),
          hostEarnings: Number(hostEarnings || 0), pendingW, byMonth: byMonth || [],
          giftsSent: Number(giftsSent || 0), giftCoins: Number(giftCoins || 0),
          pendingTopups: Number(pendingTopups || 0), openReports: Number(openReports || 0),
          openSupport: Number(openSupport || 0),
          currencySymbol: s.currencySymbol || '',
        })
      } catch {
        // keep the last good numbers on screen and surface the real error
        if (alive) setStatsErr(t('loadFailed'))
      }
    }
    load()
    return () => { alive = false }
  }, [tick])

  if (statsErr && !stats) {
    return (
      <div className="rounded-2xl bg-[#0f1220] border border-rose-500/25 p-6 text-center">
        <p className="text-sm text-slate-300">{statsErr}</p>
        <button onClick={() => setTick((n) => n + 1)} className="mt-3 rounded-xl bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 min-h-[38px]">
          {t('retry')}
        </button>
      </div>
    )
  }
  if (!stats) return <Loading label={t('loading')} />

  const cards = [
    { label: t('totalUsers'), value: stats.totalUsers, icon: Users, tone: 'text-violet-300', go: 'users' },
    { label: t('hostsCount'), value: stats.hostsCount, icon: Crown, tone: 'text-amber-300', go: 'hosts' },
    { label: t('pendingHosts'), value: stats.pendingHosts, icon: Flag, tone: 'text-rose-300', go: 'hosts' },
    { label: t('totalCalls'), value: stats.totalCalls, icon: Phone, tone: 'text-sky-300', go: 'calls' },
    { label: t('callsCompleted'), value: stats.confirmedCalls, icon: Phone, tone: 'text-emerald-300', go: 'calls' },
    { label: t('missed'), value: stats.missedCalls, icon: Phone, tone: 'text-rose-300', go: 'calls' },
    { label: t('revenue'), value: `${stats.coinsSold.toFixed(2)} ${stats.currencySymbol || ''}`.trim(), icon: CreditCard, tone: 'text-emerald-300', go: 'payments' },
    { label: t('platformCommission'), value: stats.commission, icon: TrendingUp, tone: 'text-fuchsia-300', coin: true, go: 'analytics' },
    { label: t('hostEarningsTotal'), value: stats.hostEarnings, icon: Crown, tone: 'text-amber-300', coin: true, go: 'withdrawals' },
    { label: t('pendingWithdrawals'), value: stats.pendingW, icon: ArrowUpRight, tone: 'text-rose-300', go: 'withdrawals' },
    { label: t('giftsSentStat'), value: stats.giftsSent, icon: Gift, tone: 'text-fuchsia-300', go: 'gifts' },
    { label: t('giftCoinsStat'), value: stats.giftCoins, icon: Gift, tone: 'text-fuchsia-300', coin: true, go: 'gifts' },
    { label: t('pendingTopupsStat'), value: stats.pendingTopups, icon: CreditCard, tone: 'text-amber-300', go: 'payments' },
    { label: t('openReportsStat'), value: stats.openReports, icon: Flag, tone: 'text-rose-300', go: 'reports' },
    { label: t('openSupportStat'), value: stats.openSupport, icon: LifeBuoy, tone: 'text-sky-300', go: 'support' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-display text-xl font-bold text-white">{t('overview')}</h2>
        <button onClick={() => setTick((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-[11px] font-semibold text-slate-300 min-h-[36px]">
          <TrendingUp size={12} /> {t('repRefreshed')}
        </button>
      </div>
      {statsErr ? (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-[11px] text-rose-200">{statsErr}</div>
      ) : null}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {cards.map((c, i) => (
          <button
            key={c.label}
            onClick={() => onOpen?.(c.go)}
            className="text-start rounded-2xl bg-[#0f1220] border border-white/10 p-4 naya-rise hover:border-amber-400/40 transition"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <c.icon size={16} className={c.tone} />
            <p className="text-[11px] text-slate-400 mt-2.5">{c.label}</p>
            <p className="font-display text-2xl font-extrabold text-white mt-1 flex items-center gap-1">
              {c.coin ? <Coins size={16} className="text-amber-300" /> : null}
              {typeof c.value === 'number' ? c.value.toLocaleString('en-US') : c.value}
            </p>
          </button>
        ))}
      </div>

      {(stats.byMonth || []).length > 0 ? (
        <div className="rounded-2xl bg-[#0f1220] border border-white/10 p-4">
          <h3 className="text-sm font-semibold text-white mb-3">{t('manageCalls')} — {t('coins')}</h3>
          <Chart
            spec={{
              kind: 'bar',
              labels: stats.byMonth.map((m) => m.key),
              series: [{ name: t('coins'), data: stats.byMonth.map((m) => Number(m.value || 0)) }],
              options: { title: '' },
            }}
          />
        </div>
      ) : null}

      <div className="rounded-2xl bg-[#0f1220] border border-white/10 p-4 flex items-start gap-2">
        <Package size={14} className="text-amber-300 mt-0.5 shrink-0" />
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {L('كل بطاقة أعلاه تفتح قسمها. الأرقام تُحسب على الخادم من السجلات الحقيقية لكل الفترات — وعند تعذّر القراءة يظهر خطأ وزر إعادة محاولة بدل أصفار.', 'Every card above opens its section. The numbers are computed server-side from real records across all time — when a read fails you get an error and a retry instead of zeros.')}
        </p>
      </div>
    </div>
  )
}
