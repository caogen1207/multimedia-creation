// OFM 免费通道实测脚本（N24 网管）
// 只发极小的 ping 请求，记录 HTTP 状态/延迟/错误码/回包摘要。
// 不读取、不打印任何 API Key / token / cookie；免费车道用公开的 Bearer public。
import { randomBytes } from 'node:crypto'

const OP_BASE = 'https://opencode.ai'
const OP_PATH = '/inference/openai/v1/chat/completions'
const KILO_BASE = 'https://ai-gateway.kilo.ai/api/v1'
const UA = 'opencode/latest/2.2.3/cli'
const TIMEOUT_MS = 20000

function opHeaders(session) {
  const entropy = randomBytes(32).toString('hex')
  const trace = entropy.slice(0, 32), span = entropy.slice(32, 48), parent = entropy.slice(48)
  const project = randomBytes(20).toString('hex')
  return {
    'content-type': 'application/json',
    authorization: 'Bearer public',
    'user-agent': UA,
    'x-opencode-client': 'cli',
    'x-opencode-session-id': session,
    'x-opencode-project': project,
    traceparent: `00-${trace}-${span}-01`,
    b3: `${trace}-${span}-1-${parent}`,
    'x-session-affinity': session,
    'x-session-id': session,
    'x-opencode-session': session,
    accept: 'application/json',
  }
}

const FREE_MODELS = [
  'deepseek-v4.1-flash-free',
  'mimo-v2.6-flash-free',
  'big-pickle',
  'hy4-flash-free',
  'iceman-free',
  'nemotron-3.5-super-vl-free',
  'jev-1.13-free',
  'nemotron-3.5-lightning-free',
  'subq-savant-1.4-free',
  'muse-ember-1.1-free',
  'flint-v1.1-free',
]

const KILO_MODELS = [
  'kilo-auto/free',
  'openrouter/free',
  'upstage/solar-mini-4-5-free',
  'meta/muse-ember-1.1:free',
  'recursive/flint-v1.1:free',
  'nvidia/nemotron-3.5-super-vl:free',
]

async function probe(kind, model) {
  const session = 'ofm-probe-' + randomBytes(8).toString('hex')
  const body = {
    model,
    messages: [{ role: 'user', content: 'Reply with exactly: PONG' }],
    max_tokens: 16,
    stream: false,
  }
  let url, headers
  if (kind === 'free') {
    url = OP_BASE + OP_PATH
    headers = opHeaders(session)
    // 免费车道同时接受带 opencode/ 前缀的写法
    body.model = 'opencode/' + model
  } else {
    url = KILO_BASE + '/chat/completions'
    headers = {
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': 'dsh-our-free-model',
      'http-referer': 'https://kilo.ai/',
      'x-title': 'Our Free Model',
    }
  }
  const t0 = Date.now()
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal, redirect: 'error' })
    const text = await res.text()
    const ms = Date.now() - t0
    let reply = ''
    let errMsg = ''
    try {
      const j = JSON.parse(text)
      reply = j.choices?.[0]?.message?.content ?? (j.error ? JSON.stringify(j.error) : '') ?? ''
      if (typeof reply !== 'string') reply = JSON.stringify(reply)
      errMsg = j.error?.message ?? ''
    } catch {
      errMsg = text.slice(0, 160).replace(/\s+/g, ' ')
    }
    return {
      kind, model,
      http: res.status,
      latencyMs: ms,
      ok: res.ok && reply.trim().length > 0,
      reply: reply.slice(0, 60).replace(/\s+/g, ' '),
      error: errMsg.slice(0, 200),
    }
  } catch (e) {
    return {
      kind, model,
      http: 0,
      latencyMs: Date.now() - t0,
      ok: false,
      reply: '',
      error: (e?.name === 'AbortError' ? 'TIMEOUT' : (e?.message ?? String(e))).slice(0, 200),
    }
  } finally {
    clearTimeout(timer)
  }
}

async function main() {
  const tasks = [
    ...FREE_MODELS.map(m => ['free', m]),
    ...KILO_MODELS.map(m => ['kilo', m]),
  ]
  const results = []
  const CONC = 4
  let i = 0
  async function worker() {
    while (i < tasks.length) {
      const [kind, model] = tasks[i++]
      const r = await probe(kind, model)
      results.push(r)
      const tag = r.ok ? 'OK' : 'FAIL'
      console.log(`${kind.padEnd(5)} | ${String(r.http).padEnd(4)} | ${String(r.latencyMs).padStart(6)}ms | ${tag} | ${model} | ${r.reply || ''} ${r.error || ''}`)
    }
  }
  await Promise.all(Array.from({ length: CONC }, () => worker()))
  console.log('\n=== JSON RESULT ===')
  console.log(JSON.stringify(results, null, 2))
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
