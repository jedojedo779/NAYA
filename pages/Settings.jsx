import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Languages, ShieldCheck, LifeBuoy, LogOut, PhoneCall, User, Bell, Info, ChevronRight, Camera } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { auth } from '../lib/auth'
import { saveProfile, loadSettings, setAvatar, C, sendSupportMessage } from '../hooks/data'
import { syncGiftWall } from '../hooks/giftWall'
import { useLiveShared } from '../lib/useLive'
import { Card, Btn, Badge, Toast, Logo, Avatar, Modal, Input, Textarea, Field } from '../components/ui'
import AvatarPicker from '../components/AvatarPicker'

export default function SettingsPage({ profile }) {
  const { t, lang, setLang } = useLang()
  const navigate = useNavigate()
  const [prefs, setPrefs] = useState({
    showOnline: profile?.showOnline !== false,
    allowCalls: profile?.allowCalls !== false,
    allowMessages: profile?.allowMessages !== false,
    showGifts: profile?.showGifts !== false,
  })
  const [settings, setSettings] = useState(null)
  const [toast, setToast] = useState('')
  const isOwner = auth.isAppOwner()
  const [avatar, setAvatarValue] = useState(profile?.avatarUrl || '')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerView, setPickerView] = useState('library')
  const [supportOpen, setSupportOpen] = useState(false)
  const { data: ticketRows } = useLiveShared(C.support, { limit: 50, order: '-createdAt' })
  const myTickets = (ticketRows || []).filter((tk) => tk.userId === auth.getCurrentUser()?.id)

  const openPicker = (view) => { setPickerView(view); setPickerOpen(true) }
  const pickAvatar = async (v) => {
    try {
      await setAvatar(v)
      setAvatarValue(v)
      setToast(t('avatarSaved'))
    } catch { setToast(t('error')) }
  }

  useEffect(() => { loadSettings().then(setSettings).catch(() => {}) }, [])

  const toggle = async (key) => {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    try {
      await saveProfile({ ...profile, ...next })
      // the gift switch is not only a display preference: turning it off withdraws
      // the public copies, turning it on republishes them from the private history
      if (key === 'showGifts') {
        const me = auth.getCurrentUser()
        if (me?.id) {
          try { await syncGiftWall(me.id, next.showGifts) }
          catch { if (!next.showGifts) { setToast(t('giftsHideFailed')); return } }
        }
      }
      setToast(t('saved'))
    } catch { setToast(t('error')) }
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <h1 className="font-display text-2xl font-extrabold text-white">{t('settingsTitle')}</h1>

      <Card className="space-y-3">
        <div className="flex items-center gap-4">
          <Avatar src={avatar} name={profile?.displayName} size={64} ring />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">{t('changeAvatar')}</p>
            <p className="text-[11px] text-violet-200/45 mt-0.5">{t('avatarHint')}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="soft" onClick={() => openPicker('library')}>{t('avatarLibraryBtn')}</Btn>
          <Btn variant="soft" onClick={() => openPicker('upload')}>
            <Camera size={15} /> {t('avatarUploadBtn')}
          </Btn>
        </div>
      </Card>

      <AvatarPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialView={pickerView}
        value={avatar}
        onPick={pickAvatar}
        onSkip={() => pickAvatar('')}
      />

      <Card className="space-y-1 !p-2">
        <Row icon={User} label={t('myProfile')} onClick={() => navigate('/me')} />
        <Row icon={PhoneCall} label={t('navHost')} onClick={() => navigate('/host')} />
        <Row icon={Bell} label={t('notificationsTitle')} onClick={() => navigate('/notifications')} />
        {isOwner ? <Row icon={ShieldCheck} label={t('navAdmin')} onClick={() => navigate('/admin')} accent /> : null}
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2"><Languages size={15} className="text-violet-300" /> {t('language')}</h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: 'ar', label: t('arabic') },
            { key: 'en', label: t('english') },
          ].map((o) => (
            <button
              key={o.key}
              onClick={() => setLang(o.key)}
              className={`rounded-xl border px-3 py-3 text-sm font-semibold min-h-[46px] ${lang === o.key ? 'border-violet-400/60 bg-violet-500/15 text-white' : 'border-violet-500/15 text-violet-200/70'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2"><ShieldCheck size={15} className="text-violet-300" /> {t('privacyTitle')}</h3>
        <div className="space-y-2">
          {[
            ['showOnline', t('showOnline')],
            ['allowCalls', t('allowCalls')],
            ['allowMessages', t('allowMessages')],
            ['showGifts', t('showGifts')],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => toggle(k)}
              className="w-full flex items-center justify-between rounded-xl border border-violet-500/15 px-3.5 py-3 text-sm text-violet-100/80 min-h-[46px]"
            >
              <span>{label}</span>
              <span className={`w-10 h-6 rounded-full p-0.5 transition ${prefs[k] ? 'bg-violet-500' : 'bg-white/10'}`}>
                <span className={`block w-5 h-5 rounded-full bg-white transition ${prefs[k] ? (lang === 'ar' ? '-translate-x-4' : 'translate-x-4') : ''}`} />
              </span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="space-y-2">
        <h3 className="text-sm font-bold text-white flex items-center gap-2"><LifeBuoy size={15} className="text-violet-300" /> {t('support')}</h3>
        <p className="text-xs text-violet-200/60 leading-relaxed">{t('supportText')}</p>
        <Btn variant="soft" onClick={() => setSupportOpen(true)}><LifeBuoy size={15} /> {t('contactSupport')}</Btn>
        {myTickets.length > 0 ? (
          <div className="space-y-1.5">
            {myTickets.slice(0, 5).map((tk) => (
              <div key={tk.id} className="rounded-xl naya-soft px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white truncate">{tk.subject}</p>
                  <Badge tone={tk.status === 'closed' ? 'slate' : tk.status === 'answered' ? 'green' : 'gold'}>
                    {tk.status === 'closed' ? t('ticketClosed') : tk.status === 'answered' ? t('ticketAnswered') : t('ticketOpen')}
                  </Badge>
                </div>
                {tk.reply ? <p className="text-[11px] text-violet-200/60 mt-1">{t('replyLabel')}: {tk.reply}</p> : null}
              </div>
            ))}
          </div>
        ) : null}
        <p className="text-[11px] text-violet-300/40">{t('supportEmailNote')}</p>
      </Card>

      <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} profile={profile} toast={setToast} />

      <Card>
        <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2"><Info size={15} className="text-violet-300" /> {t('account')}</h3>
        <p className="text-xs text-violet-200/60 mb-1">Email: <span dir="ltr">{auth.getCurrentUser()?.email || '—'}</span></p>
        {settings ? (
          <p className="text-[11px] text-violet-300/50">
            {t('videoCall')}: {settings.videoRate} C / {t('minuteShort')}
          </p>
        ) : null}
        <p className="text-[11px] text-violet-300/40 mt-2">{t('deleteAccountText')}</p>
        <div className="flex gap-2 mt-3">
          <Btn variant="soft" onClick={() => auth.signIn()}>{t('account')}</Btn>
          <Btn variant="danger" onClick={() => auth.signOut()}><LogOut size={15} /> {t('signOut')}</Btn>
        </div>
      </Card>

      <div className="flex flex-col items-center gap-2 py-4">
        <Logo size={40} />
        <p className="text-[11px] text-violet-200/30">NAYA · {t('tagline')}</p>
      </div>
      <Toast message={toast} />
    </div>
  )
}

function SupportModal({ open, onClose, profile, toast }) {
  const { t } = useLang()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async () => {
    if (!subject.trim() && !body.trim()) return
    setBusy(true)
    try {
      await sendSupportMessage({ subject, body, userName: profile?.displayName })
      setSubject('')
      setBody('')
      toast(t('supportSent'))
      onClose?.()
    } catch {
      toast(t('error'))
    } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('contactSupport')}>
      <div className="space-y-3">
        <Field label={t('supportSubject')}>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('supportSubject')} />
        </Field>
        <Field label={t('supportMessage')}>
          <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <p className="text-[11px] text-violet-300/40">{t('supportReplyNote')}</p>
        <div className="flex gap-2">
          <Btn variant="soft" className="flex-1" onClick={onClose}>{t('cancel')}</Btn>
          <Btn className="flex-1" loading={busy} onClick={send}>{t('send')}</Btn>
        </div>
      </div>
    </Modal>
  )
}

function Row({ icon: Icon, label, onClick, accent }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-start hover:bg-violet-500/10 min-h-[48px]">
      <Icon size={16} className={accent ? 'text-amber-300' : 'text-violet-300'} />
      <span className="flex-1 text-sm font-medium text-violet-100/85">{label}</span>
      <ChevronRight size={15} className="text-violet-300/30 rtl:rotate-180" />
    </button>
  )
}
