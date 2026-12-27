import React, { useState } from 'react'
import { useLang } from '../hooks/i18n'
import { saveProfile, usernameAvailable, COUNTRIES, getMyProfile } from '../hooks/data'
import { auth } from '../lib/auth'
import { Logo, Btn, Field, Input, Textarea, Select, Avatar, Toast } from '../components/ui'
import { Camera, Check, Sparkles } from 'lucide-react'
import AvatarPicker from '../components/AvatarPicker'

export default function ProfileSetup({ existing, onDone }) {
  const { t } = useLang()
  const user = auth.getCurrentUser()
  const [form, setForm] = useState({
    displayName: existing?.displayName || user?.displayName || '',
    username: existing?.username || '',
    bio: existing?.bio || '',
    country: existing?.country || (COUNTRIES[0] || ''),
    age: existing?.age || '',
    avatarUrl: existing?.avatarUrl || user?.avatarUrl || '',
  })
  const [adult, setAdult] = useState(false)
  const [terms, setTerms] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerView, setPickerView] = useState('library')

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const openPicker = (view) => {
    setPickerView(view)
    setPickerOpen(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!form.displayName.trim()) return setErr(t('nameRequired'))
    if (!form.username.trim()) return setErr(t('usernameRequired'))
    if (!adult || Number(form.age) < 18) return setErr(t('mustBeAdult'))
    if (!terms) return setErr(t('mustAcceptTerms'))
    setBusy(true)
    try {
      const ok = await usernameAvailable(form.username)
      if (!ok) { setErr(t('usernameTaken')); setBusy(false); return }
      await saveProfile(form)
      const p = await getMyProfile()
      onDone(p)
    } catch (ex) {
      setErr(ex?.message || t('error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="min-h-full relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 naya-glow" />
        <div className="relative mx-auto w-full max-w-2xl px-4 md:px-6 py-8 md:py-12">
          <div className="flex items-center gap-3 mb-7">
            <Logo size={46} />
            <div>
              <h1 className="font-display text-xl md:text-2xl font-extrabold text-white">{t('completeProfile')}</h1>
              <p className="text-xs text-violet-200/50 mt-0.5">{t('completeProfileSub')}</p>
            </div>
          </div>

          <form onSubmit={submit} className="naya-card p-5 md:p-7 space-y-4">
            <div className="flex items-center gap-4">
              <button type="button" onClick={() => openPicker('library')} className="relative shrink-0">
                <Avatar src={form.avatarUrl} name={form.displayName} size={78} ring zoomable={false} />
                <span className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full naya-btn grid place-items-center text-white">
                  <Sparkles size={13} />
                </span>
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white">{t('avatar')}</p>
                <p className="text-[11px] text-violet-200/45 mt-1">{t('avatarHint')}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => openPicker('library')}
                    className="rounded-xl naya-soft px-3 py-2 text-[11px] font-semibold text-violet-100 min-h-[38px]"
                  >
                    {t('avatarLibraryBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => openPicker('upload')}
                    className="rounded-xl border border-violet-500/25 px-3 py-2 text-[11px] font-semibold text-violet-200/80 inline-flex items-center gap-1.5 min-h-[38px]"
                  >
                    <Camera size={12} /> {t('avatarUploadBtn')}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={t('displayName')}>
                <Input value={form.displayName} onChange={set('displayName')} placeholder="مثال: نورة" />
              </Field>
              <Field label={t('username')}>
                <Input value={form.username} onChange={set('username')} placeholder="noura_22" dir="ltr" />
              </Field>
            </div>

            <Field label={t('bio')}>
              <Textarea rows={3} value={form.bio} onChange={set('bio')} placeholder={t('optional')} />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={t('country')}>
                <Select value={form.country} onChange={set('country')}>
                  {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label={t('age')}>
                <Input type="number" min={18} max={99} value={form.age} onChange={set('age')} placeholder="18" />
              </Field>
            </div>

            <div className="space-y-2.5 pt-1">
              <CheckRow checked={adult} onChange={setAdult} label={t('ageConfirm')} />
              <CheckRow checked={terms} onChange={setTerms} label={t('termsAccept')} />
            </div>

            {err ? <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">{err}</p> : null}

            <Btn type="submit" loading={busy} className="w-full !min-h-[50px]">{t('saveProfile')}</Btn>
            <button type="button" onClick={() => auth.signOut()} className="w-full text-xs text-violet-200/40 hover:text-violet-200 py-2">
              {t('signOut')}
            </button>

            <AvatarPicker
              open={pickerOpen}
              onClose={() => setPickerOpen(false)}
              initialView={pickerView}
              value={form.avatarUrl}
              onPick={(v) => setForm((f) => ({ ...f, avatarUrl: v, avatarId: v.slice(3) }))}
              onSkip={() => setForm((f) => ({ ...f, avatarUrl: '', avatarId: '' }))}
            />
          </form>
        </div>
      </div>
    </div>
  )
}

function CheckRow({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-full flex items-start gap-3 rounded-xl border px-3.5 py-3 text-start transition ${checked ? 'border-violet-400/50 bg-violet-500/10' : 'border-violet-500/15 bg-transparent'}`}
    >
      <span className={`mt-0.5 w-5 h-5 rounded-md grid place-items-center shrink-0 ${checked ? 'naya-btn text-white' : 'border border-violet-400/30'}`}>
        {checked ? <Check size={12} /> : null}
      </span>
      <span className="text-xs leading-relaxed text-violet-100/80">{label}</span>
    </button>
  )
}
