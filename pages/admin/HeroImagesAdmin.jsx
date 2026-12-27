import React, { useEffect, useState } from 'react'
import { ImagePlus, Trash2, ChevronUp, ChevronDown, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase-client'
import { auth } from '../../lib/auth'

export default function HeroImagesAdmin() {
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [alt, setAlt] = useState('صورة ترحيبية')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = async () => {
    setError('')
    const { data, error: e } = await supabase.from('naya_hero_images').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false })
    if (e) throw e
    setItems(data || [])
  }
  useEffect(() => { load().catch(e => setError(e.message || 'تعذر تحميل الصور')) }, [])

  const upload = async () => {
    if (!file || !auth.isAppOwner()) return
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) { setError('اختاري صورة JPG أو PNG أو WEBP أو AVIF'); return }
    if (file.size > 10 * 1024 * 1024) { setError('الحد الأقصى لحجم الصورة 10 ميجابايت'); return }
    setBusy(true); setError(''); setMessage('')
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      const path = `${Date.now()}-${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('naya-hero-images').upload(path, file, { contentType: file.type, upsert: false })
      if (uploadError) throw uploadError
      const { data: urlData } = supabase.storage.from('naya-hero-images').getPublicUrl(path)
      const { error: insertError } = await supabase.from('naya_hero_images').insert({ image_url: urlData.publicUrl, alt_ar: alt.trim() || 'صورة ترحيبية', sort_order: items.length, active: true })
      if (insertError) {
        await supabase.storage.from('naya-hero-images').remove([path])
        throw insertError
      }
      setFile(null); setAlt('صورة ترحيبية'); setMessage('تمت إضافة الصورة بنجاح')
      await load()
    } catch (e) { setError(e.message || 'فشل رفع الصورة') } finally { setBusy(false) }
  }

  const toggle = async (item) => {
    setBusy(true); setError('')
    try {
      const { error: e } = await supabase.from('naya_hero_images').update({ active: !item.active }).eq('id', item.id)
      if (e) throw e
      await load()
    } catch (e) { setError(e.message || 'تعذر تحديث الصورة') } finally { setBusy(false) }
  }
  const remove = async (item) => {
    if (!window.confirm('هل تريد حذف هذه الصورة نهائيًا؟')) return
    setBusy(true); setError('')
    try {
      const marker = '/naya-hero-images/'
      const path = item.image_url.includes(marker) ? decodeURIComponent(item.image_url.split(marker)[1].split('?')[0]) : null
      const { error: rowError } = await supabase.from('naya_hero_images').delete().eq('id', item.id)
      if (rowError) throw rowError
      if (path) await supabase.storage.from('naya-hero-images').remove([path])
      await load()
    } catch (e) { setError(e.message || 'تعذر حذف الصورة') } finally { setBusy(false) }
  }
  const move = async (index, delta) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    setBusy(true); setError('')
    try {
      const first = items[index], second = items[target]
      const [{ error: e1 }, { error: e2 }] = await Promise.all([
        supabase.from('naya_hero_images').update({ sort_order: second.sort_order }).eq('id', first.id),
        supabase.from('naya_hero_images').update({ sort_order: first.sort_order }).eq('id', second.id),
      ])
      if (e1 || e2) throw e1 || e2
      await load()
    } catch (e) { setError(e.message || 'تعذر تغيير الترتيب') } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4" dir="rtl">
      <div className="rounded-2xl border border-amber-400/20 bg-[#0f1220] p-4">
        <div className="flex items-center justify-between gap-2">
          <div><h2 className="font-bold text-white">صور الترحيب</h2><p className="mt-1 text-xs text-slate-400">ارفع الصور التي تظهر للزوار قبل تسجيل الدخول، وتحكم في ترتيبها وظهورها.</p></div>
          <button onClick={() => load().catch(e => setError(e.message))} className="rounded-xl bg-white/5 p-2 text-slate-300" title="تحديث"><RefreshCw size={16}/></button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-300">اختيار صورة
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => setFile(e.target.files?.[0] || null)} className="mt-2 block w-full text-xs text-slate-300 file:me-3 file:rounded-lg file:border-0 file:bg-violet-500/20 file:px-3 file:py-2 file:text-violet-100"/>
          </label>
          <label className="block text-xs text-slate-300">وصف الصورة
            <input value={alt} onChange={e => setAlt(e.target.value)} maxLength={160} className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white" placeholder="وصف مختصر"/>
          </label>
        </div>
        <button disabled={!file || busy} onClick={upload} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"><ImagePlus size={15}/>{busy ? 'جارٍ التنفيذ…' : 'رفع وإضافة الصورة'}</button>
        <p className="mt-2 text-[11px] text-slate-500">JPG أو PNG أو WEBP أو AVIF — الحد الأقصى 10 ميجابايت.</p>
      </div>
      {error ? <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p> : null}
      {message ? <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">{message}</p> : null}
      <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-white">معرض الصور ({items.length})</h3><span className="text-[11px] text-slate-500">الصور النشطة فقط تظهر للزوار</span></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => (
          <div key={item.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#0f1220]">
            <img src={item.image_url} alt={item.alt_ar} className="h-52 w-full object-cover" loading="lazy"/>
            <div className="p-3">
              <p className="truncate text-xs text-slate-300">{item.alt_ar}</p>
              <div className="mt-3 flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  <button disabled={busy || index===0} onClick={() => move(index,-1)} className="rounded-lg bg-white/5 p-2 text-slate-300 disabled:opacity-30" title="للأعلى"><ChevronUp size={15}/></button>
                  <button disabled={busy || index===items.length-1} onClick={() => move(index,1)} className="rounded-lg bg-white/5 p-2 text-slate-300 disabled:opacity-30" title="للأسفل"><ChevronDown size={15}/></button>
                </div>
                <div className="flex gap-1">
                  <button disabled={busy} onClick={() => toggle(item)} className="rounded-lg bg-white/5 p-2 text-slate-300" title={item.active?'إخفاء':'إظهار'}>{item.active?<Eye size={15}/>:<EyeOff size={15}/>}</button>
                  <button disabled={busy} onClick={() => remove(item)} className="rounded-lg bg-rose-500/10 p-2 text-rose-300" title="حذف"><Trash2 size={15}/></button>
                </div>
              </div>
              <p className={`mt-2 text-[10px] ${item.active?'text-emerald-300':'text-slate-500'}`}>{item.active?'ظاهرة للزوار':'مخفية'}</p>
            </div>
          </div>
        ))}
      </div>
      {!items.length ? <p className="rounded-xl bg-white/5 p-5 text-center text-xs text-slate-400">لم تتم إضافة صور مخصصة بعد. سيستمر الموقع في عرض الصور الافتراضية.</p> : null}
    </div>
  )
}
