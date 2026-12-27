import React, { useEffect, useRef, useState } from 'react'
import { Gift, Check } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { useLiveShared } from '../lib/useLive'
import { C, DEFAULT_GIFTS, getWallet } from '../hooks/data'
import { redeemGift } from '../hooks/redeem'
import { auth } from '../lib/auth'
import { Modal, Btn, Coin, Toast, Spinner } from './ui'

/**
 * Sending a gift from a profile. Coins are deducted exactly once, when the sender
 * confirms the redemption — a tap on a gift only opens the confirmation.
 */
export default function GiftPicker({ open, onClose, toUserId, toName, onSent }) {
  const { t, lang } = useLang()
  const me = auth.getCurrentUser()
  const { data: rows } = useLiveShared(C.gifts, { limit: 50 })
  const [busy, setBusy] = useState(false)
  const [balance, setBalance] = useState(0)
  const [toast, setToast] = useState('')
  const [confirming, setConfirming] = useState(null)
  const [cat, setCat] = useState('')
  // the same submission key on a retry: one confirmation can never send twice
  const keyRef = useRef(null)

  useEffect(() => { keyRef.current = null }, [confirming?.id])

  useEffect(() => {
    if (!open || !me) return
    getWallet(me.id).then((w) => setBalance(w.balance)).catch(() => {})
    setConfirming(null)
  }, [open, me?.id])

  const { data: catRows } = useLiveShared(C.giftCategories, { limit: 50 })
  const allGifts = (rows && rows.length ? rows : DEFAULT_GIFTS)
    .filter((g) => !g.hidden)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
  // categories narrow the shop only when the owner actually grouped gifts under one
  const categories = (catRows || [])
    .filter((c) => !c.hidden && allGifts.some((g) => g.category === c.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0))
  const gifts = cat ? allGifts.filter((g) => g.category === cat) : allGifts

  const send = async (gift) => {
    setBusy(true)
    try {
      if (!keyRef.current) {
        keyRef.current = (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
          : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
      }
      await redeemGift({ gift, toUserId, toName, idempotencyKey: keyRef.current })
      keyRef.current = null
      setBalance((b) => b - Number(gift.price || 0))
      setConfirming(null)
      setToast(t('redeemed'))
      onSent?.(gift)
      setTimeout(() => onClose?.(), 900)
    } catch (e) {
      const code = e?.code || ''
      setToast(
        code === 'INSUFFICIENT' ? t('giftNotEnough')
          : code === 'GIFTS_PAUSED' ? t('giftsPaused', 'إرسال الهدايا متوقف مؤقتًا من الإدارة')
            : t('error'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal open={open} onClose={onClose} title={confirming ? t('confirmRedeem') : t('chooseGift')}>
        {confirming ? (
          <div className="space-y-3">
            <div className="rounded-2xl naya-soft p-4 flex items-center gap-3">
              {confirming.image ? (
                <img src={confirming.image} alt="" className="w-12 h-12 object-contain rounded-xl" referrerPolicy="no-referrer" />
              ) : (
                <div className="text-3xl leading-none">{confirming.icon || '🎁'}</div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold text-white truncate">
                  {lang === 'ar' ? (confirming.nameAr || confirming.nameEn) : (confirming.nameEn || confirming.nameAr)}
                </p>
                <p className="text-[11px] text-violet-200/60">{t('to')}: {toName || '—'}</p>
              </div>
            </div>
            <div className="rounded-xl naya-soft px-3 py-2.5 flex items-center justify-between text-xs">
              <span className="text-violet-200/70">{t('redeemCost')}</span>
              <Coin value={confirming.price} className="text-amber-200" />
            </div>
            <div className="rounded-xl naya-soft px-3 py-2.5 flex items-center justify-between text-xs">
              <span className="text-violet-200/70">{t('redeemAfter')}</span>
              <Coin value={Math.max(0, Number(balance) - Number(confirming.price || 0))} className="text-amber-200" />
            </div>
            <div className="flex gap-2">
              <Btn variant="soft" className="flex-1" onClick={() => setConfirming(null)}>{t('cancel')}</Btn>
              <Btn className="flex-1" onClick={() => send(confirming)} loading={busy}>
                <Check size={15} /> {t('confirmRedeem')}
              </Btn>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-xl naya-soft px-3 py-2 mb-4">
              <span className="text-xs text-violet-200/70">{t('balance')}</span>
              <Coin value={balance} className="text-sm text-amber-200" />
            </div>
            {categories.length > 0 ? (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-3">
                <button
                  onClick={() => setCat('')}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${!cat ? 'bg-violet-500/30 text-white' : 'bg-white/5 text-violet-200/60'}`}
                >
                  {t('finAll')}
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${cat === c.id ? 'bg-violet-500/30 text-white' : 'bg-white/5 text-violet-200/60'}`}
                  >
                    {lang === 'ar' ? (c.nameAr || c.nameEn) : (c.nameEn || c.nameAr)}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="grid grid-cols-3 gap-2.5">
              {gifts.map((g) => (
                <button
                  key={g.id}
                  disabled={balance < Number(g.price || 0)}
                  onClick={() => setConfirming(g)}
                  className="naya-card p-3 text-center transition hover:border-violet-400/50 disabled:opacity-40 min-h-[104px]"
                >
                  {g.image ? (
                    <img src={g.image} alt="" className="w-9 h-9 object-contain mx-auto mb-1.5" loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="text-3xl leading-none mb-1.5">{g.icon || '🎁'}</div>
                  )}
                  <p className="text-[11px] font-semibold text-white truncate">{lang === 'ar' ? (g.nameAr || g.nameEn) : (g.nameEn || g.nameAr)}</p>
                  <div className="mt-1 flex justify-center">
                    <Coin value={g.price} className="text-[10px] text-amber-200" />
                  </div>
                </button>
              ))}
            </div>
            {balance < 10 ? (
              <p className="mt-4 text-[11px] text-rose-300/80 text-center">{t('insufficientCoins')} — {t('topUp')}</p>
            ) : null}
            <p className="mt-3 text-[11px] text-violet-300/40 text-center">{t('giftsAreVirtual')}</p>
          </>
        )}
      </Modal>
      <Toast message={toast} />
    </>
  )
}
