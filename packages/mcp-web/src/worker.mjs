import { rpc } from './mcp/index.mjs'
import { chat } from './chat/index.mjs'
import { fetchTrackerProgress, progressEndpoint } from './tracker/index.mjs'

async function readJson(request) {
  const reader = request.body?.getReader()
  let size = 0,
    body = ''
  const decoder = new TextDecoder()
  while (reader) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > 16384) {
      await reader.cancel()
      throw RangeError()
    }
    body += decoder.decode(value, { stream: true })
  }
  return JSON.parse(body + decoder.decode())
}
export function createHandler(requestFetch = fetch) {
  const cache = new Map()
  return async function handle(request, env, clientIP) {
    const url = new URL(request.url)
    const mcp = url.pathname === '/mcp'
    const progress = url.pathname === '/api/progress'
    if (!mcp && !progress && url.pathname !== '/api/chat') return env.ASSETS.fetch(request)
    const origin = request.headers.get('Origin')
    if (origin && origin !== url.origin) return new Response(null, { status: 403 })
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return new Response(null, { status: 415 })
    let body
    try {
      body = await readJson(request)
    } catch (e) {
      return Response.json(
        mcp
          ? { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }
          : { error: '输入无效' },
        { status: e instanceof RangeError ? 413 : 400 }
      )
    }
    async function load(mode) {
      if (cache.has(mode)) return cache.get(mode)
      const response = await env.ASSETS.fetch(new Request(new URL('/db/' + mode + '.json', url)))
      if (!response.ok) throw Error('Missing snapshot')
      const db = await response.json()
      cache.set(mode, db)
      return db
    }
    const ip = typeof clientIP === 'string' ? clientIP : request.headers.get('CF-Connecting-IP')
    try {
      if (mcp) {
        const trackerToken = request.headers.get('X-TarkovTracker-Token')
        return await rpc(body, request.headers.get('MCP-Protocol-Version'), load, {
          trackerToken,
          fetchProgress: (token, mode) => fetchTrackerProgress(token, mode, requestFetch),
        })
      }
      if (progress) return await progressEndpoint(body, ip, env, requestFetch)
      return await chat(body, ip, env, load, requestFetch)
    } catch {
      return Response.json({ error: '服务暂不可用' }, { status: 503 })
    }
  }
}
export default { fetch: createHandler() }
