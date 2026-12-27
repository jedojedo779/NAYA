import React, { useEffect, useMemo, useState } from 'react'
import { Check, Sparkles, Camera, LayoutGrid } from 'lucide-react'
import { useLang } from '../hooks/i18n'
import { AVATAR_CATEGORIES, avatarsIn, avatarIdFrom, getAvatar } from '../hooks/avatars'
import { AvatarArt } from './AvatarArt'
import { Modal, Btn, Avatar } from './ui'
import AvatarUploader from './AvatarUploader'

/**
 * Photo chooser: the illustrated library plus "upload from device" with crop.
 * `onPick` receives the stored value ('av:<id>' or an uploaded https URL).
 * `initialView` opens straight on 'upload' when a caller has its own button.
 */
export default function AvatarPicker({ open, onClose, value, onPick, onSkip, initialView = 'library' }) {
  const { t } = useLang()
  const current = avatarIdFrom(value)
  const [view, setView] = useState(initialView)
  const [cat, setCat] = useState('women')
  const [sel, setSel] = useState(current)

  useEffect(() => {
    if (!open) return
    const cur = avatarIdFrom(value)
    setSel(cur)
    setView(initialView)
    const found = getAvatar(cur)
    if (found) setCat(found.cat)
  }, [open, value, initialView])

  const list = useMemo(() => avatarsIn(cat), [cat])

  const confirm = () => {
    if (!sel) return
    onPick?.(`av:${sel}`)
    onClose?.()
  }

  const uploaded = (url) => {
    onPick?.(url)
    onClose?.()
  }

  return (
    <Modal open={open} onClose={onClose} title={view === 'upload' ? t('avatarUploadBtn') : t('avatarLibrary')} wide>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1">
          <button
            type="button"
            onClick={() => setView('library')}
            className={`rounded-xl px-3 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[42px] transition ${
              view === 'library' ? 'naya-btn text-white' : 'text-violet-200/70 hover:bg-violet-500/10'
            }`}
          >
            <LayoutGrid size={14} /> {t('avatarTabLibrary')}
          </button>
          <button
            type="button"
            onClick={() => setView('upload')}
            className={`rounded-xl px-3 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[42px] transition ${
              view === 'upload' ? 'naya-btn text-white' : 'text-violet-200/70 hover:bg-violet-500/10'
            }`}
          >
            <Camera size={14} /> {t('avatarTabUpload')}
          </button>
        </div>

        {view === 'upload' ? (
          <AvatarUploader onDone={uploaded} onCancel={onClose} />
        ) : (
          <>
            <div className="flex items-center gap-4 rounded-2xl naya-soft p-3.5">
              {sel ? (
                <AvatarArt id={sel} size={72} />
              ) : (
                <Avatar src={value} name="N" size={72} ring />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold tracking-wider text-violet-300/60 uppercase">{t('preview')}</p>
                <p className="text-sm font-semibold text-white mt-0.5">
                  {sel ? t('selectedAvatar') : t('defaultAvatar')}
                </p>
                <p className="text-[11px] text-violet-200/45 mt-0.5">{t('avatarHint')}</p>
              </div>
              <Sparkles size={18} className="text-amber-300/80 shrink-0" />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {AVATAR_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCat(c.key)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold min-h-[38px] transition ${
                    cat === c.key
                      ? 'naya-btn text-white'
                      : 'bg-white/5 text-violet-200/70 border border-violet-500/20 hover:bg-violet-500/15'
                  }`}
                >
                  {t(c.labelKey)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2.5">
              {list.map((a) => {
                const active = sel === a.id
                return (
                  <button
                    key={a.id}
                    onClick={() => setSel(a.id)}
                    aria-label={a.id}
                    className={`relative rounded-full p-0.5 transition ${
                      active ? 'ring-2 ring-violet-300 ring-offset-2 ring-offset-[#140f24]' : 'hover:scale-[1.05]'
                    }`}
                  >
                    <AvatarArt id={a.id} size={62} />
                    {active ? (
                      <span className="absolute -bottom-0.5 -end-0.5 w-5 h-5 rounded-full naya-btn grid place-items-center text-white">
                        <Check size={11} />
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Btn variant="soft" className="flex-1" onClick={() => setView('upload')}>
                <Camera size={15} /> {t('avatarUploadBtn')}
              </Btn>
              <Btn variant="ghost" className="flex-1" onClick={() => onClose?.()}>
                {t('avatarKeepCurrent')}
              </Btn>
              <Btn className="flex-1" onClick={confirm} disabled={!sel}>
                {t('useThisPhoto')}
              </Btn>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
