import React, { useEffect, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck, Sparkles, MessageCircle, Video, Heart } from 'lucide-react'
import { auth } from '../lib/auth'
import { useLang } from '../hooks/i18n'
import { BrandLockup, Logo, Btn, Toast } from '../components/ui'

const heroSlides = [
  { src: 'https://images.unsplash.com/photo-1699901853328-22534b5c0a9a?auto=format&fit=crop&fm=jpg&q=85&w=1200', alt: 'عارضة بالغة بملابس سباحة سوداء على الشاطئ' },
  { src: 'https://images.unsplash.com/photo-1691315782627-4d296d27e82f?auto=format&fit=crop&fm=jpg&q=85&w=1200', alt: 'عارضة بالغة بملابس سباحة وردية على الشاطئ' },
  { src: 'https://images.unsplash.com/photo-1694120105801-b51db377f758?auto=format&fit=crop&fm=jpg&q=85&w=1200', alt: 'عارضة بالغة بملابس سباحة في منتجع ومسبح' },
  { src: 'https://images.unsplash.com/photo-1624612720999-583c74071d58?auto=format&fit=crop&fm=jpg&q=85&w=1200', alt: 'عارضة بالغة بملابس سباحة بيضاء بإطلالة صيفية' },
]

export default function Landing() {
  const { t, lang, setLang } = useLang()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [activeSlide, setActiveSlide] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide(current => (current + 1) % heroSlides.length)
    }, 4500)
    return () => window.clearInterval(timer)
  }, [])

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

  const moveSlide = (direction) => {
    setActiveSlide(current => (current + direction + heroSlides.length) % heroSlides.length)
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
                <div className="relative overflow-hidden rounded-[2rem] border border-violet-400/20 bg-[#130d24] shadow-2xl shadow-violet-950/40">
                  <div className="relative aspect-[4/5] max-h-[520px]">
                    {heroSlides.map((slide, index) => (
                      <img
                        key={slide.src}
                        src={slide.src}
                        alt={slide.alt}
                        loading={index === 0 ? 'eager' : 'lazy'}
                        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ${index === activeSlide ? 'opacity-100' : 'opacity-0'}`}
                      />
                    ))}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#090612]/95 via-transparent to-[#090612]/15" />
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
                      <span className="rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs font-bold tracking-widest text-white">NAYA</span>
                      <span className="rounded-full bg-fuchsia-500/80 px-3 py-1 text-[11px] font-bold text-white" dir="rtl">اكتشف نايا</span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 p-5 text-center">
                      <p className="text-xl font-extrabold text-white" dir="rtl">تواصل • دردش • تعارف</p>
                      <p className="mt-1 text-xs text-white/65" dir="rtl">صور توضيحية لشخصيات بالغة</p>
                      <div className="mt-4 flex items-center justify-between">
                        <button type="button" onClick={() => moveSlide(-1)} aria-label="الصورة السابقة" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur"><ChevronRight size={20} /></button>
                        <div className="flex items-center gap-2">
                          {heroSlides.map((slide, index) => (
                            <button key={slide.src} type="button" onClick={() => setActiveSlide(index)} aria-label={`عرض الصورة ${index + 1}`} className={`h-2.5 rounded-full transition-all ${index === activeSlide ? 'w-7 bg-fuchsia-400' : 'w-2.5 bg-white/45'}`} />
                          ))}
                        </div>
                        <button type="button" onClick={() => moveSlide(1)} aria-label="الصورة التالية" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur"><ChevronLeft size={20} /></button>
                      </div>
                    </div>
                  </div>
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
