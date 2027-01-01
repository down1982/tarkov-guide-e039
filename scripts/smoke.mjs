import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { unstable_dev } from 'wrangler'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { chromium } from 'playwright'

const worker = await unstable_dev('packages/mcp-web/src/worker.mjs', {
  config: 'packages/mcp-web/wrangler.toml',
  ip: '127.0.0.1',
  port: 0,
  local: true,
  persist: false,
  experimental: { disableExperimentalWarning: true },
})
const base = 'http://127.0.0.1:' + worker.port
const client = new Client({ name: 'e039-smoke', version: '1.0' })
let browser
try {
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)))
  assert.equal((await client.listTools()).tools.length, 15)
  assert.equal((await client.listPrompts()).prompts.length, 5)
  const samplePrompt = await client.getPrompt({
    name: 'raid_prep_brief',
    arguments: { map: '海关', mode: 'pve' },
  })
  assert.match(samplePrompt.messages[0].content.text, /flowchart LR/)
  const planPrompt = await client.getPrompt({
    name: 'pre_raid_planner',
    arguments: { player_level: '18', goal: 'kappa', mode: 'pve' },
  })
  assert.match(planPrompt.messages[0].content.text, /战前作战与下一步规划/)
  console.log('SDK OK prompts/list + prompts/get')
  for (const [name, args, check] of [
    ['get_meta_manifest', {}, (r) => r.uuid.startsWith('e039')],
    ['search_tasks', { mode: 'pvps', season_only: true, query: 'UNTAR' }, (r) => r.total >= 1],
    ['get_task_detail', { mode: 'pvp', task_id_or_name: '收藏家' }, (r) => r.objectives.length === 44],
    [
      'search_items',
      { usage: 'collector', fir_only: true },
      (r) => r.total === 44 && r.results[0].advice?.priority === 'critical',
    ],
    [
      'get_hideout_requirements',
      { station: '工作台', level: 2 },
      (r) => r.results[0].levels[0].materials.length > 0,
    ],
    ['search_guides', { tag: 'UNTAR' }, (r) => r.results[0].sections.length > 0],
    [
      'plan_map_route',
      { mode: 'pve', map: '海关', max_level: 15 },
      (r) => r.routes[0]?.map === '海关' && r.routes[0].taskCount > 0 && r.routes[0].mapBrief?.duration > 0,
    ],
    [
      'get_s2_modifiers',
      { selected: ['Kappa 协议', '强化安全箱'] },
      (r) => r.summary.personal === 56 && r.validation.conflicts.length === 1 && r.validation.balance === -10,
    ],
    [
      'get_map_info',
      { mode: 'pve', map: '末路' },
      (r) => r.results[0]?.duration === 45 && r.results[0].bosses.some((b) => b.name === 'Povodyr'),
    ],
    ['search_ammo', { query: 'M855A1', min_pen: 40 }, (r) => r.total >= 1 && r.results[0].pen >= 40],
    ['search_crafts', { query: 'LEDX', role: 'output' }, (r) => r.total >= 1],
    ['search_barters', { query: 'UNTAR', trader: 'Peacekeeper' }, (r) => r.total >= 1],
    [
      'get_traders_and_prestige',
      { mode: 'pve', trader: 'Prapor' },
      (r) => r.traders.length === 1 && r.prestige.length === 6,
    ],
    [
      'render_visual_guide',
      { topic: 'raid_brief', mode: 'pve', map: '末路' },
      (r) => /flowchart LR/.test(r.mermaid) && /Povodyr/.test(r.markdown),
    ],
    [
      'build_pre_raid_plan',
      { mode: 'pve', player_level: 18, goal: 'kappa', playstyle: 'solo' },
      (r) => Boolean(r.recommendedMap) && r.tasks.length > 0 && /flowchart LR/.test(r.mermaid),
    ],
  ]) {
    const response = await client.callTool({ name, arguments: args })
    assert(!response.isError && check(response.structuredContent), name)
    console.log('SDK OK', name)
  }
  assert.equal((await fetch(base + '/mcp')).status, 405)
  assert.equal((await fetch(base + '/icon.svg')).status, 200)
  assert.equal((await fetch(base + '/apple-touch-icon.png')).status, 200)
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
  const channel =
    process.platform === 'win32'
      ? 'chrome'
      : process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app')
        ? 'chrome'
        : undefined
  browser = await chromium.launch({ channel })
  mkdirSync('.cache', { recursive: true })
  for (const width of [1366, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto(base)
    await page.waitForSelector('#results button')
    await page.check('#kappa')
    assert.match(await page.innerText('#count'), /^11 /)
    await page.fill('#q', '收藏家')
    assert.match(await page.innerText('#detail'), /Fence/)
    await page.screenshot({ path: '.cache/web-' + width + '.png', fullPage: true })
    await page.click('#detail button')
    assert.doesNotMatch(await page.innerText('h1:visible'), /^收藏家$/)
    await page.fill('#q', '')
    await page.selectOption('#map', '海关')
    await page.click('#routeBtn')
    assert.match(await page.innerText('#detail'), /必带钥匙清单/)
    await page.click('[data-tab=items]')
    await page.selectOption('#usage', 'collector')
    await page.check('#fir')
    assert.match(await page.innerText('#count'), /^44 /)
    assert.match(await page.innerText('#detail'), /留卖建议/)
    await page.route('**/api/progress', async (route) => {
      await route.fulfill({
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          mode: 'pve',
          playerLevel: 44,
          completedTaskIds: ['5c51aac186f77432ea65c552'],
          activeTaskIds: [],
          completedHideoutKeys: [],
        }),
      })
    })
    await page.click('#progressBtn')
    await page.fill('#ttToken', 'PVE_smoketesttoken123')
    await page.click('#ttFetchBtn')
    await page.getByText('0 条记录', { exact: true }).waitFor()
    assert.equal(await page.inputValue('#ttToken'), '')
    await page.click('#ttClearBtn')
    await page.getByText('44 条记录', { exact: true }).waitFor()
    await page.click('#progressClose')
    await page.click('[data-tab=ammo]')
    await page.fill('#q', 'M855A1')
    assert.match(await page.innerText('#detail'), /穿甲值/)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=maps]')
    await page.fill('#q', '末路')
    assert.match(await page.innerText('#detail'), /Povodyr/)
    assert.match(await page.innerText('#detail'), /被淹没的地下室/)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=hideout]')
    await page.fill('#q', '工作台')
    assert.match(await page.innerText('#detail'), /Lv.2/)
    await page.click('[data-mode=pvps]')
    await page.click('[data-tab=guides]')
    await page.fill('#q', 'UNTAR')
    await page.getByText('过检查点与交战规则', { exact: true }).waitFor()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=modifiers]')
    await page.fill('#modQ', 'Kappa 协议')
    await page.click('.mod-card[data-mod-id]')
    assert.match(await page.innerText('#modBalance'), /-8/)
    await page.fill('#modQ', '')
    await page.click('#modRandom')
    assert.match(await page.innerText('#modStatus'), /配点合法/)
    await page.screenshot({ path: '.cache/mod-' + width + '.png', fullPage: true })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=planner]')
    await page.waitForSelector('#planBody .plan-map-card')
    await page.fill('#planLevel', '18')
    await page.selectOption('#planGoal', 'kappa')
    const planText = await page.innerText('#planBody')
    assert.match(planText, /推荐优先出击地图/)
    assert.match(planText, /推荐弹药配装/)
    assert.match(planText, /FIR 雷达/)
    assert.match(await page.textContent('#planMdBuf'), /flowchart LR/)
    if (width >= 1366) {
      const topSet = await page.evaluate(
        () =>
          [...new Set([...document.querySelectorAll('.nav-tabs [data-tab]')].map((b) => b.offsetTop))].length
      )
      assert.equal(topSet, 1, 'Topbar tabs must fit on a single row at 1366px')
    }
    await page.screenshot({ path: '.cache/planner-' + width + '.png', fullPage: true })
    const firstDone = page.locator('#planBody .plan-task-row .copy-btn').first()
    if (await firstDone.count()) {
      await firstDone.click()
      await page.waitForSelector('#planClearDoneBtn:not([hidden])')
      await page.click('#planClearDoneBtn')
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=agent]')
    await page.waitForSelector('#agentVisualOut h3')
    assert.match(await page.innerText('#agentVisualOut'), /战前作战规划/)
    await page.click('[data-client=cursor]')
    await page.check('#agentWithToken')
    assert.match(await page.innerText('#agentSnippet'), /X-TarkovTracker-Token/)
    await page.screenshot({ path: '.cache/agent-' + width + '.png', fullPage: true })
    await page.click('[data-agent-view=markdown]')
    assert.match(await page.innerText('#agentOutCopySrc'), /flowchart LR/)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.click('[data-tab=chat]')
    await page.waitForSelector('#question')
    let posted
    await page.route('**/api/chat', async (route) => {
      posted = route.request().postDataJSON()
      await route.fulfill({
        contentType: 'text/event-stream; charset=utf-8',
        body: [{ sources: ['UNTAR 规则'] }, { text: '先装备' }, { text: '电台' }, { done: true }]
          .map((frame) => 'data: ' + JSON.stringify(frame) + '\n\n')
          .join(''),
      })
    })
    await page.fill('#question', 'UNTAR 检查点怎么过？')
    await page.click('#chat summary')
    await page.fill('#key', 'local-test-value')
    await page.click('#chat .primary')
    await page.getByText('先装备电台', { exact: true }).waitFor()
    assert.equal(posted.mode, 'pvps')
    assert.equal(posted.key, 'local-test-value')
    assert.equal(await page.inputValue('#key'), '')
    assert.match(await page.innerText('#sources'), /UNTAR/)
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    assert.deepEqual(errors, [])
    console.log('Chrome OK', width)
    await page.close()
  }
} finally {
  await browser?.close()
  await client.close()
  await worker.stop()
}
