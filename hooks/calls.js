import { auth } from '../lib/auth'
import { supabase } from '../lib/supabase-client.js'

function fail(code, message=code) { const e=new Error(message); e.code=code; return e }
async function rpc(name,args) {
  if (!supabase) throw fail('BACKEND_NOT_CONFIGURED')
  const {data,error}=await supabase.rpc(name,args)
  if (error) { const msg=String(error.message||''); const code=['AUTH_REQUIRED','BAD_CALL','NOT_AVAILABLE','INSUFFICIENT','CALL_NOT_RINGING','CALL_NOT_ACTIVE','NOT_CALL_PARTICIPANT','CALLS_PAUSED'].find(x=>msg.includes(x)); throw fail(code||'CALL_OPERATION_FAILED',code||msg) }
  return data
}
function mapCall(row) {
  if (!row) return null
  return { id:row.id, callerId:row.caller_id, callerName:row.caller_name||'', callerAvatar:row.caller_avatar||'', calleeId:row.callee_id, calleeName:row.callee_name||'', calleeAvatar:row.callee_avatar||'', type:row.type, rate:Number(row.rate||0), status:row.status, startedAt:row.started_at, endedAt:row.ended_at, durationSec:Number(row.duration_sec||0), billedMinutes:Number(row.billed_minutes||0), coinsSpent:Number(row.coins_spent||0), hostEarnings:Number(row.host_earnings||0), platformFee:Number(row.platform_fee||0), settlementState:row.settlement_state, createdAt:row.created_at }
}
export async function startCall({caller,callee}) {
  if (!caller?.id || !callee?.id || caller.id===callee.id) throw fail('BAD_CALL')
  const row=await rpc('naya_start_call',{p_callee:callee.id})
  return mapCall(row)
}
export async function cancelCall(call) {
  const me=auth.getCurrentUser(); if(!call||call.callerId!==me?.id)return false
  const ok=await rpc('naya_cancel_call',{p_call:call.id})
  return !!ok
}
export const RING_TIMEOUT_MS=90*1000
export function isStaleRinging(call) { if(!call||call.status!=='ringing')return false; const started=new Date(call.createdAt||0).getTime(); return !!started && Date.now()-started>RING_TIMEOUT_MS }
export async function acceptCall(call) { if(!call)throw fail('BAD_CALL'); return mapCall(await rpc('naya_accept_call',{p_call:call.id})) }
export async function declineCall(call) {
  if(!call)return false
  const ok=await rpc('naya_decline_call',{p_call:call.id})
  return !!ok
}
export async function markCallConnected(callId) { return !!(await rpc('naya_mark_call_connected',{p_call:callId})) }
export async function endCall(call,opts={}) {
  if(!call)throw fail('BAD_CALL')
  // Each endpoint must report its own actual WebRTC connected state. The server
  // bills only after both endpoints have marked connected, and calculates time itself.
  if(opts.connected===true) await markCallConnected(call.id).catch(()=>{})
  const row=await rpc('naya_end_call',{p_call:call.id})
  const result=mapCall(row)
  return {settled:result?.settlementState==='settled'||result?.status==='completed',cost:Number(result?.coinsSpent||0),call:result,unconnected:Number(result?.coinsSpent||0)===0}
}
