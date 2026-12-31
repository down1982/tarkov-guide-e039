import { createHandler } from './worker.mjs'
import pve from '../dist/db/pve.json'
import pvp from '../dist/db/pvp.json'
import pvps from '../dist/db/pvps.json'

const assets = { '/db/pve.json': pve, '/db/pvp.json': pvp, '/db/pvps.json': pvps }
const handler = createHandler()
const windows = new Map()
const CHAT_LIMITER = {
  limit({ key }) {
    const now = Date.now()
    if (windows.size >= 4096) {
      for (const [id, entry] of windows) if (entry.end <= now) windows.delete(id)
      if (windows.size >= 4096 && !windows.has(key)) return { success: false }
    }
    if (!windows.has(key) || windows.get(key).end <= now) windows.set(key, { end: now + 60000, count: 0 })
    return { success: ++windows.get(key).count <= 6 }
  },
}
export function onRequest({ request, env }) {
  // The platform IP replaces any caller-supplied forwarding header.
  return handler(
    request,
    {
      LLM_MODEL: env.LLM_MODEL,
      LLM_BASE_URL: env.LLM_BASE_URL,
      LLM_API_KEY: env.LLM_API_KEY,
      CHAT_LIMITER,
      ASSETS: { fetch: (r) => new Response(assets[new URL(r.url).pathname] || null) },
    },
    request.eo?.clientIp || ''
  )
}
