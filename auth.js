/** NAYA authentication — Supabase Auth (email/password + recovery). */
import { supabase } from './supabase-client.js'
import { storeGet, storeSet, storeRemove } from './_session-store.js'
import { clearIdentityCaches } from './_identity-cache.js'
import { reauthRealtimeClients } from './_realtime-options.js'
import { noteIdentityChange } from './_identity-change.js'

const TOKEN_KEY = '__whacka_auth_token' // retained key name for compatibility with existing app modules
const USER_KEY = '__whacka_auth_user'
const listeners = new Set()
let currentUser = null
let authReady = false

function mapUser(user) {
  if (!user) return null
  const meta = user.user_metadata || {}
  return {
    id: user.id,
    email: user.email || '',
    displayName: meta.display_name || meta.full_name || (user.email ? user.email.split('@')[0] : 'NAYA user'),
    avatarUrl: meta.avatar_url || null,
  }
}
function notify(user) {
  currentUser = user
  try {
    if (user) {
      storeSet(USER_KEY, JSON.stringify(user))
      // The Supabase access token is a JWT; legacy helpers can read it while they are migrated.
      void supabase?.auth.getSession().then(({ data }) => {
        const token = data?.session?.access_token
        if (token) storeSet(TOKEN_KEY, token)
      })
    } else {
      storeRemove(USER_KEY)
      storeRemove(TOKEN_KEY)
    }
  } catch {}
  for (const fn of listeners) { try { fn(user) } catch (e) { console.error('[auth] listener error', e) } }
  void reauthRealtimeClients()
  noteIdentityChange()
}
function identityChangedFrom(previous) {
  if (previous && previous.id !== currentUser?.id) clearIdentityCaches(previous.id)
}

function showAuthDialog() {
  if (!supabase) throw new Error('Supabase is not configured. Check the NAYA environment settings.')
  if (typeof document === 'undefined') throw new Error('Authentication requires a browser.')
  return new Promise((resolve) => {
    const arabic = (document.documentElement.lang || '').toLowerCase().startsWith('ar') || document.documentElement.dir === 'rtl'
    const words = arabic
      ? { title:'تسجيل الدخول إلى نايا', email:'البريد الإلكتروني', password:'كلمة المرور', name:'الاسم الظاهر (اختياري)', login:'دخول', signup:'إنشاء حساب', switchSignup:'ليس لديك حساب؟ إنشاء حساب', switchLogin:'لديك حساب؟ تسجيل الدخول', forgot:'نسيت كلمة المرور؟', send:'إرسال رابط الاستعادة', cancel:'إلغاء', busy:'جارٍ التنفيذ…', sent:'تم إرسال رابط الاستعادة إلى بريدك.', verify:'تم إنشاء الحساب. افحص بريدك لتأكيده ثم سجّل الدخول.', error:'تعذر إكمال العملية.' }
      : { title:'Sign in to NAYA', email:'Email address', password:'Password', name:'Display name (optional)', login:'Sign in', signup:'Create account', switchSignup:"No account? Create one", switchLogin:'Already registered? Sign in', forgot:'Forgot password?', send:'Send recovery link', cancel:'Cancel', busy:'Please wait…', sent:'Password recovery link sent.', verify:'Account created. Check your email to confirm, then sign in.', error:'Could not complete the request.' }
    let mode = 'login'
    const overlay = document.createElement('div')
    Object.assign(overlay.style, { position:'fixed', inset:'0', zIndex:'100000', background:'rgba(0,0,0,.66)', display:'grid', placeItems:'center', padding:'18px', direction:arabic?'rtl':'ltr' })
    const panel = document.createElement('div')
    Object.assign(panel.style, { width:'min(100%,420px)', background:'#fff', color:'#171717', borderRadius:'18px', padding:'24px', boxShadow:'0 20px 70px rgba(0,0,0,.3)', fontFamily:'system-ui,sans-serif' })
    const title = document.createElement('h2'); title.textContent=words.title; Object.assign(title.style,{margin:'0 0 18px',fontSize:'22px'})
    const form = document.createElement('form'); Object.assign(form.style,{display:'grid',gap:'11px'})
    const makeInput = (placeholder,type='text') => { const el=document.createElement('input'); el.type=type; el.placeholder=placeholder; el.autocomplete=type==='password'?'current-password':type==='email'?'email':'name'; Object.assign(el.style,{boxSizing:'border-box',width:'100%',padding:'12px 13px',border:'1px solid #d1d5db',borderRadius:'10px',fontSize:'15px'}); return el }
    const name = makeInput(words.name); name.autocomplete='name'
    const email = makeInput(words.email,'email'); email.required=true
    const password = makeInput(words.password,'password'); password.required=true; password.minLength=8; password.maxLength=128
    const status=document.createElement('div'); Object.assign(status.style,{fontSize:'13px',minHeight:'18px',color:'#b42318'})
    const submit=document.createElement('button'); submit.type='submit'; Object.assign(submit.style,{padding:'12px',border:0,borderRadius:'10px',background:'#171717',color:'#fff',fontWeight:'700',fontSize:'15px',cursor:'pointer'})
    const switcher=document.createElement('button'); switcher.type='button'; Object.assign(switcher.style,{border:0,background:'transparent',color:'#2563eb',padding:'6px',cursor:'pointer'})
    const forgot=document.createElement('button'); forgot.type='button'; forgot.textContent=words.forgot; Object.assign(forgot.style,{border:0,background:'transparent',color:'#2563eb',padding:'4px',cursor:'pointer'})
    const cancel=document.createElement('button'); cancel.type='button'; cancel.textContent=words.cancel; Object.assign(cancel.style,{padding:'10px',border:'1px solid #d1d5db',borderRadius:'10px',background:'#fff',cursor:'pointer'})
    const finish=(value)=>{ overlay.remove(); resolve(value) }
    const render=()=>{ title.textContent=words.title; submit.textContent=mode==='login'?words.login:words.signup; switcher.textContent=mode==='login'?words.switchSignup:words.switchLogin; name.hidden=mode==='login'; forgot.hidden=mode!=='login'; status.textContent=''; password.autocomplete=mode==='login'?'current-password':'new-password' }
    switcher.onclick=()=>{mode=mode==='login'?'signup':'login';render()}
    cancel.onclick=()=>finish(null)
    overlay.addEventListener('click',(e)=>{if(e.target===overlay)finish(null)})
    forgot.onclick=async()=>{ if(!email.value){status.textContent=words.error;email.focus();return}; const {error}=await supabase.auth.resetPasswordForEmail(email.value,{redirectTo:window.location.origin}); status.style.color=error?'#b42318':'#067647';status.textContent=error?(error.message||words.error):words.sent }
    form.onsubmit=async(e)=>{e.preventDefault();submit.disabled=true;submit.textContent=words.busy;status.textContent='';status.style.color='#b42318';try{let result;if(mode==='login'){result=await supabase.auth.signInWithPassword({email:email.value.trim(),password:password.value})}else{result=await supabase.auth.signUp({email:email.value.trim(),password:password.value,options:{data:{display_name:name.value.trim()}}})}if(result.error)throw result.error;if(result.data.session){finish(mapUser(result.data.user));return}if(mode==='signup'){status.style.color='#067647';status.textContent=words.verify}else{status.textContent=words.error}}catch(err){status.textContent=err?.message||words.error}finally{submit.disabled=false;submit.textContent=mode==='login'?words.login:words.signup}}
    form.append(name,email,password,status,submit,switcher,forgot,cancel); panel.append(title,form); overlay.append(panel); document.body.append(overlay); render(); email.focus()
  })
}

if (supabase) {
  supabase.auth.getSession().then(({data,error})=>{ if(error) console.warn('[NAYA auth] session restore failed',error); notify(mapUser(data?.session?.user||null)); authReady=true })
  supabase.auth.onAuthStateChange((_event,session)=>{ const previous=currentUser; notify(mapUser(session?.user||null)); identityChangedFrom(previous); authReady=true })
}

export const auth = {
  async signIn() { if (!supabase) throw new Error('NAYA Supabase configuration is missing.'); if (currentUser) return currentUser; return showAuthDialog() },
  async signOut() { const previous=currentUser; if(supabase){const {error}=await supabase.auth.signOut();if(error)throw error} notify(null);identityChangedFrom(previous) },
  getCurrentUser() { return currentUser },
  isAuthenticated() { return !!currentUser },
  onAuthChange(callback) { listeners.add(callback); try{callback(currentUser)}catch(e){console.error('[auth] callback error',e)} return ()=>listeners.delete(callback) },
  isAppOwner() { const ownerId=import.meta.env.VITE_APP_OWNER_ID; return !!ownerId&&!!currentUser&&currentUser.id===ownerId },
  getToken() { return storeGet(TOKEN_KEY) },
  isReady() { return authReady },
}

/** Compatibility hook for existing team/session modules during migration. */
export function adoptSession(user) { notify(user || null) }
