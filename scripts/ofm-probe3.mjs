// Kilo 流式 SSE 实测：确认 stream:true 能逐帧回包
const KILO_BASE = 'https://ai-gateway.kilo.ai/api/v1'
const body = {
  model:'upstage/solar-mini-4-5-free',
  messages:[{role:'user',content:'Reply with exactly: PONG'}],
  max_tokens:64,
  stream:true,
  reasoning:{enabled:false},
}
const ctl = new AbortController()
const t = setTimeout(()=>ctl.abort(), 30000)
const started = Date.now()
let dataFrames = 0, sample = '', rawHead = ''
try {
  const res = await fetch(KILO_BASE+'/chat/completions', {
    method:'POST', signal:ctl.signal,
    headers:{'content-type':'application/json',accept:'text/event-stream','user-agent':'dsh-our-free-model','http-referer':'https://kilo.ai/','x-title':'Our Free Model'},
    body:JSON.stringify(body),
  })
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    const chunk = dec.decode(value, {stream:true})
    if (rawHead.length < 200) rawHead += chunk
    for (const line of chunk.split('\n')) {
      if (line.startsWith('data:')) {
        const payload = line.slice(5).trim()
        if (payload && payload !== '[DONE]') {
          dataFrames++
          try { const j=JSON.parse(payload); const c=j.choices?.[0]?.delta?.content; if(c) sample+=c } catch {}
        }
      }
    }
  }
  console.log(JSON.stringify({status:res.status, ms:Date.now()-started, dataFrames, content:sample.slice(0,80), head:rawHead.slice(0,160)}, null, 2))
} catch(e) {
  console.log(JSON.stringify({status:0, ms:Date.now()-started, error:String(e?.name||e)}, null, 2))
} finally { clearTimeout(t) }
