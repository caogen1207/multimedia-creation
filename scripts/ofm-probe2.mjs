// OFM 补充实测：Kilo 大预算+关思考复测、免费车道完整错误体
import { randomBytes } from 'node:crypto'
const KILO_BASE = 'https://ai-gateway.kilo.ai/api/v1'
const OP_BASE = 'https://opencode.ai'
const UA = 'opencode/latest/2.2.3/cli'
const TIMEOUT_MS = 60000

function opHeaders(session) {
  const e = randomBytes(32).toString('hex')
  const trace = e.slice(0,32), span = e.slice(32,48), parent = e.slice(48)
  return {
    'content-type':'application/json', authorization:'Bearer public', 'user-agent':UA,
    'x-opencode-client':'cli', 'x-opencode-session-id':session,
    'x-opencode-project':randomBytes(20).toString('hex'),
    traceparent:`00-${trace}-${span}-01`, b3:`${trace}-${span}-1-${parent}`,
    'x-session-affinity':session, 'x-session-id':session, 'x-opencode-session':session,
    accept:'application/json',
  }
}
const session = 'ofm-probe2-' + randomBytes(8).toString('hex')

// Kilo 复测：大输出预算 + 尝试关闭思考
const KILO = [
  { model:'kilo-auto/free', noThink:false },
  { model:'openrouter/free', noThink:false },
  { model:'meta/muse-ember-1.1:free', noThink:true },
  { model:'recursive/flint-v1.1:free', noThink:true },
  { model:'nvidia/nemotron-3.5-super-vl:free', noThink:true },
  { model:'upstage/solar-mini-4-5-free', noThink:true },
]

async function kiloProbe({model, noThink}) {
  const body = {
    model,
    messages:[{role:'user', content:'Reply with exactly: PONG'}],
    max_tokens:512,
    stream:false,
    ...(noThink ? { reasoning:{ enabled:false } } : {}),
  }
  const ctl = new AbortController()
  const t = setTimeout(()=>ctl.abort(), TIMEOUT_MS)
  const started = Date.now()
  try {
    const res = await fetch(KILO_BASE+'/chat/completions', {
      method:'POST', signal:ctl.signal,
      headers:{'content-type':'application/json',accept:'application/json','user-agent':'dsh-our-free-model','http-referer':'https://kilo.ai/','x-title':'Our Free Model'},
      body:JSON.stringify(body),
    })
    const text = await res.text()
    let summary=''
    try { const j=JSON.parse(text); summary = (j.choices?.[0]?.message?.content ?? j.error?.message ?? '').toString().slice(0,80) } catch { summary = text.slice(0,80) }
    return { model, status:res.status, ms:Date.now()-started, ok:summary.trim().length>0, summary }
  } catch(e) {
    return { model, status:0, ms:Date.now()-started, ok:false, summary:String(e?.name||e) }
  } finally { clearTimeout(t) }
}

async function freeProbe() {
  const ctl = new AbortController()
  const t = setTimeout(()=>ctl.abort(), 20000)
  const started = Date.now()
  try {
    const res = await fetch(OP_BASE+'/inference/openai/v1/chat/completions', {
      method:'POST', signal:ctl.signal,
      headers:opHeaders(session),
      body:JSON.stringify({model:'opencode/deepseek-v4.1-flash-free',messages:[{role:'user',content:'PONG'}],max_tokens:16,stream:false}),
    })
    const text = await res.text()
    return { status:res.status, ms:Date.now()-started, body:text.slice(0,400) }
  } catch(e) { return { status:0, ms:Date.now()-started, body:String(e?.name||e) } }
  finally { clearTimeout(t) }
}

const kiloResults = []
for (const m of KILO) kiloResults.push(await kiloProbe(m))
const freeResult = await freeProbe()
console.log(JSON.stringify({ kiloResults, freeResult }, null, 2))
