import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { onRequest as mcp } from '../edge-functions/mcp.js'
import { onRequest as chat } from '../edge-functions/api/chat.js'
import { onRequest as progress } from '../edge-functions/api/progress.js'
assert(statSync('packages/mcp-web/build/edgeone.mjs').size < 5 * 1024 * 1024)
function call(path, data, clientIp) {
  const request = new Request('https://edge.example' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': 'untrusted' },
    body: JSON.stringify(data),
  })
  request.eo = { clientIp }
  const fn = path === '/mcp' ? mcp : path === '/api/progress' ? progress : chat
  return fn({ request, env: {} })
}
const r = await call('/mcp', {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: { name: 'search_items', arguments: { usage: 'collector' } },
})
assert.equal((await r.json()).result.structuredContent.total, 44)
assert.equal((await call('/api/progress', { mode: 'pve', token: 'bad' })).status, 503)
assert.equal((await call('/api/progress', { mode: 'pve', token: 'bad' }, 'prog-ip')).status, 400)
const q = { question: '无关' }
assert.equal((await call('/api/chat', q)).status, 503)
for (let i = 0; i < 7; i++) assert.equal((await call('/api/chat', q, 'ip')).status, i === 6 ? 429 : 422)
assert.equal((await call('/api/chat', q, 'another')).status, 422)
console.log('EdgeOne local adapter OK')
