import assert from 'node:assert/strict'
import { unstable_dev } from 'wrangler'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
const worker = await unstable_dev('packages/mcp-web/src/worker.mjs', {
  config: 'packages/mcp-web/wrangler.toml',
  ip: '127.0.0.1',
  port: 0,
  local: true,
  experimental: { disableExperimentalWarning: true },
})
const base = 'http://127.0.0.1:' + worker.port
const client = new Client({ name: 'e039-smoke', version: '1.0' })
try {
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)))
  assert.equal((await client.listTools()).tools.length, 6)
  for (const [name, args, check] of [
    ['get_meta_manifest', {}, (r) => r.uuid.startsWith('e039')],
    ['search_tasks', { mode: 'pvps', season_only: true, query: 'UNTAR' }, (r) => r.total >= 1],
    ['get_task_detail', { mode: 'pvp', task_id_or_name: '收藏家' }, (r) => r.objectives.length === 44],
    ['search_items', { usage: 'collector', fir_only: true }, (r) => r.total === 44],
    [
      'get_hideout_requirements',
      { station: '工作台', level: 2 },
      (r) => r.results[0].levels[0].materials.length > 0,
    ],
    ['search_guides', { tag: 'UNTAR' }, (r) => r.results[0].sections.length > 0],
  ]) {
    const response = await client.callTool({ name, arguments: args })
    assert(!response.isError && check(response.structuredContent), name)
    console.log('SDK OK', name)
  }
  assert.equal((await fetch(base + '/mcp')).status, 405)
  assert.match(await (await fetch(base + '/llms.txt')).text(), /\/data\/generated\/tasks.json/)
  const statuses = []
  for (let i = 0; i < 7; i++) {
    const r = await fetch(base + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '无关' }),
    })
    statuses.push(r.status)
  }
  console.log('Limiter', statuses)
  assert.deepEqual(statuses, [422, 422, 422, 422, 422, 422, 429])
} finally {
  await client.close()
  await worker.stop()
}
