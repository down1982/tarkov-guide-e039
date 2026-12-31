import context from '../../../shared/context.js'
import shared from '../../../shared/query.js'
const fail = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function chat(input, ip, env, load, requestFetch = fetch) {
  if (!ip || !env.CHAT_LIMITER) return fail(503, '未配置限流服务')
  if (!(await env.CHAT_LIMITER.limit({ key: ip })).success) return fail(429, '请求频繁，请稍后再试')
  if (
    !input ||
    typeof input.question !== 'string' ||
    input.question.length > 300 ||
    Object.keys(input).some((k) => !['mode', 'question', 'key'].includes(k)) ||
    (input.key !== undefined && (typeof input.key !== 'string' || !/^[!-~]{1,512}$/.test(input.key)))
  )
    return fail(400, '请提交 1–300 字的攻略问题')
  const mode = input.mode ?? 'pve'
  if (!shared.modes.includes(mode)) return fail(400, '模式无效')
  const db = await load(mode)
  const rag = context.prompt(
    { ...db, guides: db.guides.filter((g) => g.modes.includes(mode)) },
    input.question,
    mode
  )
  if (!rag) return fail(422, '请包含本模式下的具体任务、物品、设施或攻略关键词')
  const key = input.key || env.LLM_API_KEY
  if (!key || !env.LLM_MODEL || !env.LLM_BASE_URL) return fail(503, '问答尚未配置，可继续查表')
  try {
    const url = new URL(env.LLM_BASE_URL.replace(/\/+$/, '') + '/chat/completions')
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw Error()
    const response = await requestFetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: env.LLM_MODEL, messages: rag.messages, max_tokens: 700, stream: true }),
    })
    if (!response.ok || !response.body) return fail(502, '问答服务暂不可用')
    return streamAnswer(response, rag.sources)
  } catch {
    return fail(502, '问答服务连接失败')
  }
}
function streamAnswer(response, sources) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (data) => controller.enqueue(encoder.encode('data: ' + JSON.stringify(data) + '\n\n'))
      let buffer = '',
        size = 0,
        answered = false
      try {
        emit({ sources })
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          size += value.length
          if (size > 256000) throw Error()
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop()
          for (const line of lines) {
            if (!line.startsWith('data:')) continue
            const data = line.slice(5).trim()
            if (data === '[DONE]') {
              emit(answered ? { done: true } : { error: '未收到回答' })
              return
            }
            if (!data) continue
            const text = JSON.parse(data).choices?.[0]?.delta?.content
            if (typeof text === 'string' && text) {
              emit({ text })
              answered = true
            }
          }
        }
        emit({ error: '回答中断' })
      } catch {
        emit({ error: '问答流异常' })
      } finally {
        controller.close()
        await reader.cancel().catch(() => {})
      }
    },
    cancel() {
      return reader.cancel()
    },
  })
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
