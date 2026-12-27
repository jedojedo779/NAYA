import React, { useState } from 'react'
import { ArrowRight, ShieldCheck, Sparkles, MessageCircle, Video, Heart } from 'lucide-react'
import { auth } from '../lib/auth'
import { useLang } from '../hooks/i18n'
import { BrandLockup, Logo, Btn, Toast } from '../components/ui'

export default function Landing() {
  const { t, lang, setLang } = useLang()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')

  const signIn = async () => {
    setBusy(true)
    try {
      await auth.signIn()
    } catch (e) {
      setToast(t('error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[rgb(var(--color-bg))]">
      <div className="relative min-h-full">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] naya-glow" />
        <div className="relative mx-auto w-full max-w-6xl px-5 md:px-8 pt-[env(safe-area-inset-top,0px)] pb-16">
          <header className="flex items-center justify-between py-5">
            <div className="flex items-center gap-2.5">
              <Logo size={38} />
              <span className="font-display font-extrabold text-white tracking-[0.14em] text-lg">NAYA</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
                className="rounded-xl naya-soft px-3 py-2 text-xs font-bold text-violet-100 min-h-[40px]"
              >
                {lang === 'ar' ? 'English' : 'العربية'}
              </button>
              <Btn onClick={signIn} loading={busy} className="!min-h-[40px] !px-4">{t('signIn')}</Btn>
            </div>
          </header>

          <section className="grid lg:grid-cols-2 gap-10 items-center pt-6 md:pt-14">
            <div className="naya-rise">
              <div className="inline-flex items-center gap-2 rounded-full naya-soft px-3 py-1.5 text-[11px] font-bold text-violet-200 mb-6">
                <Sparkles size={13} /> {t('tagline')}
              </div>
              <h1 className="font-display text-4xl md:text-6xl font-extrabold leading-[1.1] text-white">
                <span className="naya-gradient-text">{t('heroTitle')}</span>
              </h1>
              <p className="mt-5 text-base md:text-lg text-violet-100/60 max-w-xl leading-relaxed">{t('heroSub')}</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Btn onClick={signIn} loading={busy} className="!min-h-[52px] !px-7 !text-base">
                  {t('cta')} <ArrowRight size={17} className={lang === 'ar' ? 'rotate-180' : ''} />
                </Btn>
                <span className="inline-flex items-center gap-1.5 text-xs text-violet-200/50">
                  <ShieldCheck size={14} /> {t('adultsOnly')}
                </span>
              </div>
            </div>

            <div className="naya-rise order-first lg:order-none" style={{ animationDelay: '120ms' }}>
              <div className="relative mx-auto max-w-md">
                <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-violet-600/25 via-fuchsia-600/10 to-amber-300/10 blur-2xl" />
                <div className="relative naya-card p-6 md:p-9">
                  <BrandLockup height={230} />
                  <div className="mt-6 flex items-center justify-center gap-5 text-violet-300/50">
                    <MessageCircle size={17} />
                    <Video size={17} />
                    <Heart size={17} />
                  </div>
                  <p className="mt-3 text-center text-xs font-semibold text-violet-200/60" dir="rtl">تواصل • دردش • تعارف</p>
                </div>
              </div>
            </div>
          </section>

          <footer className="mt-16 pt-6 border-t border-violet-500/10 flex flex-col md:flex-row items-center justify-between gap-3">
            <p className="text-xs text-violet-200/40">© {new Date().getFullYear()} NAYA — {t('tagline')}</p>
            <Btn onClick={signIn} loading={busy} variant="soft" className="!min-h-[44px]">{t('signIn')}</Btn>
          </footer>
        </div>
      </div>
      <Toast message={toast} />
    </div>
  )
}
