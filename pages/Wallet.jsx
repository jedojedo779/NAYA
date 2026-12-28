import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Wallet as WalletIcon, Plus, ArrowDownLeft, ArrowUpRight, Info, Sparkles, Receipt, Clock,
  Gift as GiftIcon, Banknote, Search, Check, Coins,
} from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client'
import { db } from '../lib/db'
import {
  C, DEFAULT_PACKAGES, DEFAULT_GIFTS, getWallet, loadSettings,
  money,
  logAudit, fmtDate, loadPaymentMethods, requestTopup,
} from '../hooks/data'
import { accountType, hostState, redeemGift, requestConversion, moneyFor } from '../hooks/redeem'
import { publishGiftWall } from '../hooks/giftWall'
import { Card, Btn, Coin, Badge, Loading, Empty, Toast, Modal, Avatar, Field, Input, Select } from '../components/ui'

export default function WalletPage({ profile }) {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const [wallet, setWallet] = useState({ balance: 0, earnings: 0 })
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [manualPkg, setManualPkg] = useState(null)
  const [accountKind, setAccountKind] = useState('user')
  // the server's own verdict: the conversion role AND the host record AND not paused.
  // The form is only drawn when all three hold, so the screen can never offer a
  // conversion the data server would refuse.
  const [hostOk, setHostOk] = useState(false)
  const [redeemTarget, setRedeemTarget] = useState(null)
  const [methods, setMethods] = useState([])
  const [offerPopup, setOfferPopup] = useState(null)

  const { data: ledger } = useLiveShared(C.ledger, { limit: 200, order: '-createdAt' })
  const { data: pkgRows } = useLiveShared(C.packages, { limit: 20 })
  const { data: payRows } = useLiveShared(C.payments, { limit: 100, order: '-createdAt' })
  const { data: giftRows } = useLiveShared(C.gifts, { limit: 100 })
  const { data: withdrawalRows } = useLiveShared(C.withdrawals, { limit: 100, order: '-createdAt' })
  const { data: giftTxRows } = useLiveShared(C.giftTx, { limit: 120, order: '-createdAt' })
  // the wallet row itself is watched, so a gift, a top-up approval or an earnings
  // change shows up in the balance without reloading the page
  const { data: walletRows } = useLiveShared(C.wallets, { limit: 20 })

  useEffect(() => {
    const row = (walletRows || []).find((r) => r.id === me?.id)
    if (!row) return
    setWallet({ balance: Number(row.balance || 0), earnings: Number(row.earnings || 0) })
  }, [walletRows, me?.id])

  const refreshWallet = () => {
    if (!me) return
    getWallet(me.id).then(setWallet).catch(() => {})
  }

  useEffect(() => {
    if (!me) return
    Promise.all([getWallet(me.id), loadSettings(), accountType(me.id), hostState(me.id).catch(() => ({ approved: false }))])
      .then(([w, s, kind, state]) => {
        setWallet(w); setSettings(s); setAccountKind(kind)
        setHostOk(!!state?.approved)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
    loadPaymentMethods().then(setMethods).catch(() => {})
    // gifts received while the profile switch is on become visible to visitors as
    // soon as the owner is in the app (the switch itself is re-checked inside)
    publishGiftWall(me.id).catch(() => {})
  }, [me?.id])

  const tx = (ledger || []).filter((r) => r.userId === me?.id)
  const myPayments = (payRows || []).filter((r) => r.userId === me?.id)
  const myConversions = (withdrawalRows || []).filter((r) => r.hostId === me?.id)
  const packages = (pkgRows && pkgRows.length ? pkgRows : DEFAULT_PACKAGES)
    .filter((p) => !p.hidden)
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
  const gifts = (giftRows && giftRows.length ? giftRows : DEFAULT_GIFTS)
    .filter((g) => !g.hidden)
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))

  const isOfferActive = (p) => !!p?.offerEnabled && p.offerPrice != null
    && Number(p.offerPrice) >= 0
    && (!p.offerStartsAt || new Date(p.offerStartsAt).getTime() <= Date.now())
    && (!p.offerEndsAt || new Date(p.offerEndsAt).getTime() >= Date.now())
  const liveOffers = packages.filter((p) => isOfferActive(p))
  useEffect(() => {
    if (!me?.id || !pkgRows?.length || offerPopup) return
    const next = liveOffers.find((p) => p.offerPopup)
    if (!next) return
    const key = `naya:offer-dismissed:${me.id}:${next.id}`
    try { if (localStorage.getItem(key) === '1') return } catch {}
    setOfferPopup(next)
  }, [me?.id, pkgRows, offerPopup])

  const isApproved = hostOk
  const receivedGifts = (giftTxRows || []).filter((g) => g.toId === me?.id)
  const sentGifts = tx.filter((r) => r.kind === 'gift_sent')
  const kindLabel = (k) => {
    const map = {
      topup: t('txTopup'), spend: t('txSpend'), call_spend: t('txSpend'),
      gift_sent: t('txGiftSent'), gift_received: t('txGiftReceived'),
      call_earning: t('txEarning'), earning: t('txEarning'),
      withdraw: t('txWithdraw'), withdraw_request: t('txConvertRequest'),
      withdraw_refund: t('txConvertRefund'),
      commission: t('txCommission'), adjust: t('txAdjust'),
    }
    return map[k] || k
  }

  const payTone = (s) => (s === 'confirmed' ? 'green' : s === 'failed' ? 'rose' : 'gold')
  const payLabel = (s) => (s === 'confirmed' ? t('pConfirmed') : s === 'failed' ? t('pFailed') : t('pPending'))

  const buyPackage = async (pkg) => {
    setBusy(pkg.id)
    try {
      // No client-side payment confirmation or wallet credit is trusted during migration.
      // Create a pending request; an authenticated server-side admin/webhook must confirm it.
      setManualPkg({ pkg })
      return
    } catch (e) {
      setToast(t('error'))
    } finally {
      setBusy('')
    }
  }

  if (loading) return <Loading label={t('loading')} />

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-white">{t('walletTitle')}</h1>
        <p className="text-xs text-violet-200/50 mt-1 max-w-xl">{t('coinStoreIntro')}</p>
      </div>

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-16 end-0 w-40 h-40 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <p className="text-xs text-violet-200/60 flex items-center gap-1.5"><WalletIcon size={13} /> {t('balance')}</p>
              <p className="font-display text-4xl font-extrabold text-white mt-2 flex items-center gap-2">
                <Coin value={wallet.balance} />
              </p>
            </div>
            {isApproved ? (
              <div>
                <p className="text-xs text-violet-200/60 flex items-center gap-1.5"><Coins size={13} /> {t('earningsAvailable')}</p>
                <p className="font-display text-2xl font-extrabold naya-gold mt-2 flex items-center gap-1.5">
                  <Coin value={wallet.earnings} />
                </p>
              </div>
            ) : null}
          </div>
          <Btn onClick={() => document.getElementById('packages')?.scrollIntoView({ behavior: 'smooth' })}>
            <Plus size={15} /> {t('buyCoins')}
          </Btn>
        </div>
      </Card>

      {/* ── Buying coins ─────────────────────────────────── */}
      <section id="packages" className="scroll-mt-20">
        <h2 className="font-display font-bold text-white mb-3 flex items-center gap-2"><Sparkles size={16} className="text-amber-300" /> {t('packages')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {packages.map((p) => (
            <div key={p.id} className="naya-card p-4 flex flex-col transition hover:border-violet-400/40">
              <div className="flex items-center justify-center w-11 h-11 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 text-[#3a2606] font-black mx-auto">C</div>
              <p className="font-display text-2xl font-extrabold text-white text-center mt-3">
                {(Number(p.coins) + Number(p.bonus || 0) + (isOfferActive(p) ? Number(p.offerBonus || 0) : 0)).toLocaleString('en-US')}
              </p>
              {p.bonus ? <p className="text-center"><Badge tone="gold">+{p.bonus} {t('coins')}</Badge></p> : null}
              <p className="text-center text-sm font-semibold text-violet-200/80 mt-2">
                {isOfferActive(p) ? <><span className="line-through text-slate-500 me-2">{money(p.price, settings)}</span><span className="text-emerald-300">{money(p.offerPrice, settings)}</span></> : money(p.price, settings)}
              </p>
              {isOfferActive(p) && Number(p.offerBonus) > 0 ? <p className="text-center text-[10px] text-emerald-300">+{Number(p.offerBonus).toLocaleString('en-US')} كوينز هدية</p> : null}
              {isOfferActive(p) && p.offerTitleAr ? <p className="text-center text-[11px] text-amber-200 mt-1">{p.offerTitleAr}</p> : null}
              <Btn className="mt-3 w-full !min-h-[40px] !text-xs" onClick={() => buyPackage(p)} loading={busy === p.id}>
                {t('buyNow')}
              </Btn>
            </div>
          ))}
        </div>
        {Number(settings?.minTopup) || Number(settings?.maxTopup) ? (
          <p className="mt-2.5 text-[11px] text-violet-200/50">
            {t('topupLimits')}: {money(settings?.minTopup || 0, settings)} — {money(settings?.maxTopup || 0, settings)}
          </p>
        ) : null}
        <div className="mt-3 rounded-2xl border border-violet-400/20 bg-violet-500/5 p-3.5 flex gap-2.5">
          <Info size={15} className="text-violet-300 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-violet-100/60">
            {t('topupManualText')} {t('paymentNote')}
          </p>
        </div>
      </section>

      {/* ── Redeem coins for gifts ───────────────────────── */}
      <section>
        <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
          <div>
            <h2 className="font-display font-bold text-white flex items-center gap-2"><GiftIcon size={16} className="text-fuchsia-300" /> {t('redeemTitle')}</h2>
            <p className="text-[11px] text-violet-200/50 mt-1 max-w-lg">{t('redeemSub')}</p>
          </div>
          <Badge tone="violet">{t('giftsOnlyType')}</Badge>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {gifts.map((g) => {
            const price = Number(g.price) || 0
            const can = Number(wallet.balance) >= price
            return (
              <button
                key={g.id}
                onClick={() => setRedeemTarget(g)}
                className="naya-card p-3 text-center transition hover:border-violet-400/50 disabled:opacity-50 min-h-[128px] flex flex-col items-center justify-center"
                disabled={!can}
              >
                {g.image ? (
                  <img src={g.image} alt="" className="w-12 h-12 object-contain rounded-xl" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <div className="text-3xl leading-none mb-1.5">{g.icon || '🎁'}</div>
                )}
                <p className="text-[11px] font-semibold text-white truncate max-w-full">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
                <div className="mt-1"><Coin value={price} className="text-[10px] text-amber-200" /></div>
                <span className={`mt-2 text-[10px] font-bold rounded-lg px-2 py-1 ${can ? 'bg-violet-500/20 text-violet-200' : 'bg-white/5 text-violet-200/40'}`}>
                  {can ? t('redeemNow') : t('giftNotEnough')}
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-[11px] text-violet-300/40 mt-2">{t('giftsAreVirtual')}</p>
        {!isApproved ? (
          <div className="mt-2 rounded-2xl border border-violet-400/20 bg-violet-500/5 p-3.5 flex gap-2.5">
            <Info size={15} className="text-violet-300 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-violet-100/60">{t('giftsAreVirtual')} {t('cashSub')}</p>
          </div>
        ) : null}
      </section>

      {/* ── Coins → money (approved accounts only) ───────── */}
      {isApproved ? (
        <ConvertSection
          settings={settings}
          wallet={wallet}
          myConversions={myConversions}
          onDone={refreshWallet}
          toast={setToast}
        />
      ) : null}

      {/* ── Gift log: what arrived, what you sent ── */}
      <section>
        <h2 className="font-display font-bold text-white mb-3 flex items-center gap-2"><GiftIcon size={16} className="text-fuchsia-300" /> {t('giftLogTitle')}</h2>
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-wide text-violet-300/60 mb-2">{t('giftsReceived')} ({receivedGifts.length})</p>
            {receivedGifts.length === 0 ? (
              <Card><Empty icon={GiftIcon} title={t('noGiftsReceived')} /></Card>
            ) : (
              <div className="space-y-2">
                {receivedGifts.slice(0, 12).map((g) => (
                  <div key={g.id} className="naya-card p-3 flex items-center gap-3">
                    {g.image ? (
                      <img src={g.image} alt="" className="w-9 h-9 object-contain rounded-lg shrink-0" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="text-2xl leading-none shrink-0">{g.icon || '🎁'}</span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
                      <p className="text-[11px] text-violet-300/50 truncate">{t('from')}: {g.fromName || '—'} · {fmtDate(g.createdAt, lang)}</p>
                    </div>
                    <Coin value={g.price} className="text-[11px] text-amber-200 shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-wide text-violet-300/60 mb-2">{t('giftsSent')} ({sentGifts.length})</p>
            {sentGifts.length === 0 ? (
              <Card><Empty icon={GiftIcon} title={t('noGiftsSent')} /></Card>
            ) : (
              <div className="space-y-2">
                {sentGifts.slice(0, 12).map((r) => (
                  <div key={r.id} className="naya-card p-3 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0"><GiftIcon size={14} className="text-fuchsia-300" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">{r.note || '—'}</p>
                      <p className="text-[11px] text-violet-300/50">{fmtDate(r.createdAt, lang)}</p>
                    </div>
                    <span className="text-[11px] font-bold text-rose-300 shrink-0">{r.amount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className="text-[11px] text-violet-300/40 mt-2">{t('giftLogNote')}</p>
      </section>

      <section>
        <h2 className="font-display font-bold text-white mb-3 flex items-center gap-2"><Clock size={16} className="text-violet-300" /> {t('purchaseStatus')}</h2>
        {myPayments.length === 0 ? (
          <Card><Empty icon={Receipt} title={t('noPurchases')} /></Card>
        ) : (
          <div className="space-y-2">
            {myPayments.slice(0, 10).map((p) => (
              <div key={p.id} className="naya-card p-3.5 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0"><Receipt size={15} className="text-violet-300" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{p.coins} {t('coins')} · ${Number(p.price || 0).toFixed(2)}</p>
                  <p className="text-[11px] text-violet-300/50">{fmtDate(p.createdAt, lang)} · {p.method || 'manual'}</p>
                </div>
                <Badge tone={payTone(p.status)}>{payLabel(p.status)}</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-display font-bold text-white mb-3">{t('purchaseHistory')}</h2>
        {tx.length === 0 ? (
          <Card><Empty icon={WalletIcon} title={t('noTransactions')} /></Card>
        ) : (
          <div className="space-y-2">
            {tx.map((r) => {
              const positive = Number(r.amount) > 0
              return (
                <div key={r.id} className="naya-card p-3.5 flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${positive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                    {positive ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white">{kindLabel(r.kind)}</p>
                    <p className="text-[11px] text-violet-300/50 truncate">{r.note || '—'}</p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className={`text-sm font-bold ${positive ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {positive ? '+' : ''}{r.amount}
                    </p>
                    <p className="text-[10px] text-violet-300/40">{fmtDate(r.createdAt, lang)}</p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <GiftRedeemModal
        gift={redeemTarget}
        balance={wallet.balance}
        onClose={() => setRedeemTarget(null)}
        onDone={() => { refreshWallet(); setRedeemTarget(null) }}
        toast={setToast}
      />
      {offerPopup ? (
        <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm grid place-items-center p-4" dir="rtl">
          <div className="w-full max-w-md rounded-3xl border border-amber-300/30 bg-[#111020] p-5 shadow-2xl">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-amber-300 to-fuchsia-500 text-2xl text-black">%</div>
            <p className="mt-4 text-center text-xs font-bold text-amber-200">عرض خاص من نايا</p>
            <h2 className="mt-2 text-center text-2xl font-extrabold text-white">{offerPopup.offerTitleAr || 'عرض لفترة محدودة'}</h2>
            <p className="mt-2 text-center text-sm leading-6 text-violet-100/70">{offerPopup.offerTextAr || 'استفد من السعر الخاص واشحن رصيدك الآن.'}</p>
            <div className="mt-4 rounded-2xl bg-white/5 p-4 text-center">
              <p className="text-2xl font-black text-white">{(Number(offerPopup.coins || 0) + Number(offerPopup.bonus || 0) + Number(offerPopup.offerBonus || 0)).toLocaleString('en-US')} {t('coins')}</p>
              <p className="mt-2 text-lg font-bold text-emerald-300">{money(offerPopup.offerPrice, settings)} <span className="text-xs text-slate-500 line-through">{money(offerPopup.price, settings)}</span></p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Btn variant="soft" onClick={() => { try { localStorage.setItem(`naya:offer-dismissed:${me?.id}:${offerPopup.id}`, '1') } catch {}; setOfferPopup(null) }}>إغلاق العرض</Btn>
              <Btn onClick={() => { const selected = offerPopup; try { localStorage.setItem(`naya:offer-dismissed:${me?.id}:${selected.id}`, '1') } catch {}; setOfferPopup(null); buyPackage(selected) }}>الدخول للعرض والشحن</Btn>
            </div>
          </div>
        </div>
      ) : null}
      {liveOffers.length ? <div className="mb-3 flex flex-wrap gap-2">{liveOffers.map((p) => <button key={p.id} onClick={() => setOfferPopup(p)} className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-[11px] font-semibold text-amber-100">عرض: {p.offerTitleAr || 'عرض خاص'} · {money(p.offerPrice, settings)}</button>)}</div> : null}
      <TopupRequestModal
        pkg={manualPkg}
        methods={methods}
        settings={settings}
        onClose={() => setManualPkg(null)}
        onDone={() => { setManualPkg(null); refreshWallet() }}
        toast={setToast}
      />
      <Toast message={toast} />
    </div>
  )
}

// ── Redeem a gift: pick a recipient, confirm the cost, then charge once ──
function GiftRedeemModal({ gift, balance, onClose, onDone, toast }) {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const { data: profileRows } = useLiveShared(C.profiles, { limit: 200 })
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(null)
  const [busy, setBusy] = useState(false)
  // one tap, one charge: the same submission key on a retry cannot send twice
  const keyRef = useRef(null)

  useEffect(() => { setPicked(null); setQuery(''); keyRef.current = null }, [gift?.id])
  useEffect(() => { keyRef.current = null }, [picked?.id])

  const people = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (profileRows || [])
      .filter((p) => p.id !== me?.id && !p.suspended)
      .filter((p) => !q || String(p.displayName || '').toLowerCase().includes(q) || String(p.username || '').toLowerCase().includes(q))
      .slice(0, 40)
  }, [profileRows, query, me?.id])

  if (!gift) return null

  const price = Number(gift.price) || 0
  const after = Number(balance) - price

  const confirm = async () => {
    if (!picked) return
    setBusy(true)
    try {
      if (!keyRef.current) {
        keyRef.current = (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
      }
      await redeemGift({ gift, toUserId: picked.id, toName: picked.displayName, idempotencyKey: keyRef.current })
      keyRef.current = null
      toast(t('redeemed'))
      onDone?.()
    } catch (e) {
      const map = {
        INSUFFICIENT: t('giftNotEnough'),
        BAD_RECIPIENT: t('noRecipient'),
      }
      toast(map[e?.code] || t('error'))
    } finally { setBusy(false) }
  }

  return (
    <Modal open={!!gift} onClose={onClose} title={t('confirmRedeem')}>
      <div className="space-y-3">
        <div className="rounded-2xl naya-soft p-4 flex items-center gap-3">
          {gift.image ? (
            <img src={gift.image} alt="" className="w-12 h-12 object-contain rounded-xl" referrerPolicy="no-referrer" />
          ) : (
            <div className="text-3xl leading-none">{gift.icon || '🎁'}</div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-white truncate">
              {lang === 'ar' ? (gift.nameAr || gift.nameEn) : (gift.nameEn || gift.nameAr)}
            </p>
            <p className="text-[11px] text-violet-200/60 flex items-center gap-2 mt-0.5">
              {t('redeemCost')}: <Coin value={price} className="text-amber-200 text-[11px]" />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="w-7 h-7 rounded-lg bg-[#120d22] border border-violet-500/20 grid place-items-center text-violet-300"><Search size={13} /></span>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchPlaceholder')} className="!py-2 !text-xs" />
        </div>

        <div className="max-h-52 overflow-y-auto rounded-2xl border border-violet-500/20 divide-y divide-white/5">
          {people.length === 0 ? (
            <p className="text-xs text-violet-200/50 text-center py-6">{t('noRecipient')}</p>
          ) : people.map((p) => (
            <button
              key={p.id}
              onClick={() => setPicked(p)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-start transition ${picked?.id === p.id ? 'bg-violet-500/20' : 'hover:bg-white/5'}`}
            >
              <Avatar src={p.avatarUrl} name={p.displayName} size={30} zoomable={false} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{p.displayName}</p>
                <p className="text-[10px] text-violet-300/50 truncate" dir="ltr">@{p.username}</p>
              </div>
              {picked?.id === p.id ? <Check size={14} className="text-violet-300" /> : null}
            </button>
          ))}
        </div>

        <div className="rounded-xl naya-soft px-3 py-2 flex items-center justify-between text-[11px]">
          <span className="text-violet-200/70">{t('redeemAfter')}</span>
          <Coin value={Math.max(0, after)} className="text-amber-200" />
        </div>
        <p className="text-[11px] text-violet-300/40">{t('giftsAreVirtual')}</p>

        <div className="flex gap-2">
          <Btn variant="soft" className="flex-1" onClick={onClose}>{t('cancel')}</Btn>
          <Btn className="flex-1" onClick={confirm} loading={busy} disabled={!picked || after < 0}>
            {t('confirmRedeem')}
          </Btn>
        </div>
      </div>
    </Modal>
  )
}

// ── Coins → money — approved calls accounts only ──
function ConvertSection({ settings, wallet, myConversions, onDone, toast }) {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank')
  const [account, setAccount] = useState('')
  const [busy, setBusy] = useState(false)
  // one submission, one request: the key stays the same while the form does not
  // change, so a retry after a slow network can never hold the coins twice
  const keyRef = useRef(null)
  const rate = Number(settings?.payoutRate) || 0
  const minC = Number(settings?.minConvertCoins) || 0
  const maxC = Number(settings?.maxConvertCoins) || 0
  const coins = Math.floor(Number(amount) || 0)
  const due = moneyFor(coins, rate)

  useEffect(() => { keyRef.current = null }, [amount, method, account])

  const submit = async () => {
    setBusy(true)
    try {
      if (!keyRef.current) {
        keyRef.current = (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
      }
      await requestConversion({
        coins, method, account,
        profile: { displayName: me?.displayName },
        idempotencyKey: keyRef.current,
      })
      keyRef.current = null
      toast(t('convertSent'))
      setAmount('')
      onDone?.()
    } catch (e) {
      const map = {
        NOT_ELIGIBLE: t('convertNotHost'),
        RULE_DENIED: t('convertServerDenied'),
        BELOW_MIN: t('belowConvertMin'),
        ABOVE_MAX: t('aboveConvertMax'),
        NOT_ENOUGH_EARNINGS: t('convertNotEnough'),
        RATE_MISSING: t('error'),
      }
      toast(map[e?.code] || t('error'))
    } finally { setBusy(false) }
  }

  const tone = (s) => (s === 'paid' || s === 'approved' ? 'green' : s === 'rejected' ? 'rose' : s === 'under_review' ? 'violet' : 'gold')
  const label = (s) => ({
    pending: t('wPending'), under_review: t('wUnderReview'), approved: t('wApproved'),
    rejected: t('wRejected'), paid: t('wPaid'),
  }[s] || s)

  return (
    <section>
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h2 className="font-display font-bold text-white flex items-center gap-2"><Banknote size={16} className="text-emerald-300" /> {t('cashTitle')}</h2>
          <p className="text-[11px] text-violet-200/50 mt-1 max-w-lg">{t('cashSub')}</p>
        </div>
        <Badge tone="green">{t('cashType')}</Badge>
      </div>

      <Card className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl naya-soft px-2 py-2.5">
            <p className="text-[10px] text-violet-200/60">{t('convertRate')}</p>
            <p className="text-sm font-bold text-white mt-0.5">${rate.toFixed(2)}</p>
            <p className="text-[9px] text-violet-300/40">{t('ratePerCoin')}</p>
          </div>
          <div className="rounded-xl naya-soft px-2 py-2.5">
            <p className="text-[10px] text-violet-200/60">{t('minConvert')}</p>
            <p className="text-sm font-bold text-white mt-0.5">{minC}</p>
            <p className="text-[9px] text-violet-300/40">{t('coins')}</p>
          </div>
          <div className="rounded-xl naya-soft px-2 py-2.5">
            <p className="text-[10px] text-violet-200/60">{t('maxConvert')}</p>
            <p className="text-sm font-bold text-white mt-0.5">{maxC}</p>
            <p className="text-[9px] text-violet-300/40">{t('coins')}</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5">
          <Field label={t('convertAmount')}>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(minC)} />
          </Field>
          <Field label={t('withdrawalMethod')}>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="bank">Bank</option>
              <option value="paypal">PayPal</option>
              <option value="wallet">Wallet</option>
            </Select>
          </Field>
          <Field label={t('withdrawalAccount')}>
            <Input value={account} onChange={(e) => setAccount(e.target.value)} dir="ltr" />
          </Field>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap rounded-xl border border-emerald-400/20 bg-emerald-500/5 px-3 py-2.5">
          <p className="text-[11px] text-violet-200/70">{t('convertYouGet')}</p>
          <p className="font-display font-extrabold text-emerald-300">${due.toFixed(2)}</p>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-[11px] text-violet-300/50">
            {t('earningsAvailable')}: {wallet.earnings} {t('coins')} · {t('convertDeductNote')}
          </p>
          <Btn onClick={submit} loading={busy} disabled={coins <= 0}>
            <ArrowUpRight size={15} /> {t('requestConvert')}
          </Btn>
        </div>
        <p className="text-[11px] text-amber-200/70">{t('paidNote')}</p>
      </Card>

      <h3 className="font-display font-bold text-white mt-4 mb-2">{t('conversionRequests')}</h3>
      {myConversions.length === 0 ? (
        <Card><Empty icon={Banknote} title={t('noConversion')} /></Card>
      ) : (
        <div className="space-y-2">
          {myConversions.map((w) => (
            <div key={w.id} className="naya-card p-3.5 flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl naya-soft grid place-items-center shrink-0"><Banknote size={15} className="text-emerald-300" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  {w.amount} {t('coins')} · ${Number(w.money || 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-violet-300/50">
                  {fmtDate(w.createdAt, lang)} · {w.method}
                  {w.refunded ? ` · ${t('txConvertRefund')}` : ''}
                </p>
              </div>
              <Badge tone={tone(w.status)}>{label(w.status)}</Badge>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-violet-300/40 mt-2">{t('rejectRefundNote')}</p>
    </section>
  )
}

function TopupRequestModal({ pkg, methods, settings, onClose, onDone, toast }) {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const list = methods && methods.length ? methods : []
  const [methodId, setMethodId] = useState('')
  const [reference, setReference] = useState('')
  const [senderName, setSenderName] = useState(me?.displayName || '')
  const [receipt, setReceipt] = useState(null)
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)

  useEffect(() => {
    if (!pkg) return
    keyRef.current = null
    setReference(''); setReceipt(null); setSenderName(me?.displayName || '')
    setMethodId(list[0]?.id || '')
  }, [pkg?.pkg?.id, list.length])

  if (!pkg) return null
  const chosen = list.find((m) => m.id === methodId) || list[0] || null
  const chosenName = chosen ? (lang === 'ar' ? (chosen.nameAr || chosen.nameEn) : (chosen.nameEn || chosen.nameAr)) : ''

  const submit = async () => {
    if (!chosen) { toast(t('noPaymentMethods')); return }
    if (!senderName.trim()) { toast('اكتب اسم صاحب التحويل'); return }
    if (!receipt) { toast('ارفع صورة إثبات التحويل أولاً'); return }
    if (!/^image\/(jpeg|png|webp)$/.test(receipt.type) || receipt.size > 8 * 1024 * 1024) { toast('الصورة يجب أن تكون JPG أو PNG أو WEBP وبحجم لا يتجاوز 8 ميجابايت'); return }
    if (!supabase || !me?.id) { toast(t('error')); return }
    setBusy(true)
    let uploadedPath = ''
    try {
      if (!keyRef.current) keyRef.current = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '').slice(0, 20) : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
      const ext = receipt.type.split('/')[1].replace('jpeg','jpg')
      uploadedPath = `${me.id}/${keyRef.current}.${ext}`
      const { error: uploadError } = await supabase.storage.from('naya-topup-receipts').upload(uploadedPath, receipt, { contentType: receipt.type, upsert: false })
      if (uploadError) throw uploadError
      await requestTopup({ pkg: pkg.pkg, method: chosen.id, reference, idempotencyKey: keyRef.current, senderName: senderName.trim(), receiptPath: uploadedPath })
      keyRef.current = null
      toast(t('topupRequestSent')); onDone?.()
    } catch (e) {
      if (uploadedPath) await supabase.storage.from('naya-topup-receipts').remove([uploadedPath]).catch(() => {})
      if (e?.code === 'DUPLICATE_REFERENCE') toast(t('duplicateReference'))
      else if (String(e?.message || '').includes('SENDER_NAME_REQUIRED')) toast('اسم صاحب التحويل مطلوب')
      else if (String(e?.message || '').includes('RECEIPT_REQUIRED')) toast('صورة إثبات التحويل مطلوبة')
      else toast(e?.message || t('error'))
    } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm" dir="rtl">
      <button aria-label="إغلاق" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default" />
      <aside className="absolute inset-y-0 right-0 w-full max-w-xl overflow-y-auto border-l border-violet-400/20 bg-[#0b0b18] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0b0b18]/95 px-5 py-4 backdrop-blur">
          <div><p className="text-xs text-violet-300/60">NAYA · شحن المحفظة</p><h2 className="mt-1 text-lg font-bold text-white">إتمام طلب الشحن</h2></div>
          <button onClick={onClose} className="rounded-xl bg-white/5 px-3 py-2 text-sm text-slate-300">إغلاق ✕</button>
        </div>
        <div className="space-y-5 p-5">
          <div className="rounded-2xl border border-violet-400/20 bg-violet-500/10 p-4">
            <p className="text-xs text-violet-200/70">الباقة المختارة</p>
            <p className="mt-1 text-2xl font-extrabold text-white">{(Number(pkg.pkg.coins) + Number(pkg.pkg.bonus || 0)).toLocaleString('en-US')} {t('coins')}</p>
            <p className="mt-1 text-sm text-amber-200">{money(pkg.pkg.price, settings)}</p>
          </div>
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-white">1. اختر وسيلة التحويل</h3>
            {list.length ? list.map(m => <button key={m.id} type="button" onClick={() => setMethodId(m.id)} className={`w-full rounded-xl border p-3 text-start transition ${chosen?.id===m.id?'border-violet-400 bg-violet-500/10':'border-white/10 bg-white/[0.02]'}`}>
              <div className="flex items-center gap-2">{m.logo ? <img src={m.logo} alt="" className="h-8 w-8 rounded-lg object-contain"/> : <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500/15">↗</span>}<span className="flex-1 text-sm font-semibold text-white">{lang==='ar'?(m.nameAr||m.nameEn):(m.nameEn||m.nameAr)}</span><span className={`h-4 w-4 rounded-full border ${chosen?.id===m.id?'border-violet-300 bg-violet-400':'border-slate-600'}`}/></div>
            </button>) : <p className="rounded-xl bg-white/5 p-3 text-xs text-rose-200">لا توجد وسيلة شحن مفعّلة حاليًا. يرجى التواصل مع الدعم.</p>}
          </section>
          {chosen ? <section className="space-y-2 rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4">
            <h3 className="text-sm font-bold text-white">2. حوّل المبلغ إلى البيانات التالية</h3>
            <div className="rounded-xl bg-black/20 p-3">
              <p className="text-[11px] text-slate-400">وسيلة التحويل</p><p className="mt-1 font-bold text-white">{chosenName}</p>
              <p className="mt-3 text-[11px] text-slate-400">رقم المحفظة / الحساب</p><p dir="ltr" className="mt-1 select-all text-lg font-bold text-amber-200">{chosen.account || 'لم يضف المالك رقم التحويل بعد'}</p>
              <p className="mt-3 text-[11px] text-slate-400">اسم صاحب الحساب</p><p className="mt-1 text-sm font-semibold text-white">{chosen.holder || 'غير محدد'}</p>
              {(lang==='ar'?chosen.detailAr:chosen.detailEn) ? <p className="mt-3 text-xs leading-6 text-slate-300">{lang==='ar'?chosen.detailAr:chosen.detailEn}</p>:null}
            </div>
          </section> : null}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-white">3. أرسل بيانات التحويل</h3>
            <Field label="اسم الشخص الذي قام بالتحويل"><Input value={senderName} onChange={e=>setSenderName(e.target.value)} placeholder="الاسم كما يظهر في التحويل"/></Field>
            <Field label="رقم العملية (اختياري)"><Input value={reference} onChange={e=>setReference(e.target.value)} dir="ltr" placeholder="Transaction ID"/></Field>
            <Field label="صورة إيصال / إثبات التحويل"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setReceipt(e.target.files?.[0]||null)} className="block w-full rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-slate-300 file:me-3 file:rounded-lg file:border-0 file:bg-violet-500/20 file:px-3 file:py-2 file:text-violet-100"/></Field>
            {receipt ? <div className="flex items-center gap-3 rounded-xl bg-white/5 p-2"><img src={URL.createObjectURL(receipt)} alt="معاينة الإيصال" className="h-20 w-20 rounded-lg object-cover"/><span className="min-w-0 flex-1 truncate text-xs text-slate-300">{receipt.name}</span><button onClick={()=>setReceipt(null)} className="text-xs text-rose-300">إزالة</button></div>:null}
            <p className="text-[11px] leading-5 text-slate-400">سيظل الرصيد معلّقًا حتى يراجع المالك الإيصال ويوافق على الطلب. لا تتم إضافة الكوينز تلقائيًا بمجرد إرسال الصورة.</p>
          </section>
          <div className="flex gap-2 border-t border-white/10 pt-4"><Btn variant="soft" className="flex-1" onClick={onClose}>إلغاء</Btn><Btn className="flex-1" onClick={submit} loading={busy} disabled={!chosen || !receipt || !senderName.trim()}>إرسال طلب الشحن</Btn></div>
        </div>
      </aside>
    </div>
  )
}
