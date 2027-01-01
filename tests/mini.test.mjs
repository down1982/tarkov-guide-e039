import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import compiler from 'miniprogram-compiler'
import { snapshot } from '../packages/shared/snapshot.mjs'
import { createGuide } from '../apps/miniprogram/cloudfunctions/guide/service.js'
const require = createRequire(import.meta.url)
const root = path.resolve('apps/miniprogram/miniprogram')
const mini = (p) => require(path.join(root, p))
const load = mini('generated/snapshot')
const page = (name) => {
  let result
  global.Page = (obj) => {
    result = obj
  }
  const target = path.join(root, 'pages', name, 'index.js')
  delete require.cache[target]
  require(target)
  result.setData = (data) => Object.assign(result.data, data)
  return result
}
test('offline pack round trips all three modes, matches cloud and stays under 2 MiB', () => {
  for (const m of ['pve', 'pvp', 'pvps']) assert.deepEqual(load(m), snapshot(m))
  const bytes = readdirSync(root, { recursive: true }).reduce((n, k) => {
    const stat = statSync(path.join(root, k))
    return n + (stat.isFile() ? stat.size : 0)
  }, 0)
  assert(bytes < 2 * 1024 * 1024)
  assert(
    readFileSync(root + '/generated/snapshot.js').equals(
      readFileSync(root + '/../cloudfunctions/syncData/snapshot.js')
    )
  )
  for (const f of ['context', 'query'])
    assert(
      readFileSync('packages/shared/' + f + '.js').equals(
        readFileSync(root + '/../cloudfunctions/guide/' + f + '.js')
      )
    )
})
test('native WXML/WXSS compilation, home, detail and disabled QA rendering', async () => {
  const appCfg = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'))
  assert.equal(appCfg.window.navigationBarBackgroundColor, '#0d1014')
  assert.equal(appCfg.window.backgroundColor, '#0d1014')
  const render = new Function('global', 'window', compiler.wxmlToJs(root))({}, {})
  const style = compiler.wxssToJs(root)
  assert(style.length > 500)
  new Function('global', style)
  const view = (name, data) => JSON.stringify(render('pages/' + name + '/index.wxml')(data))
  global.getApp = () => ({ globalData: { cloudReady: false } })
  global.wx = { getStorageSync: () => null }
  const home = page('home')
  home.onLoad()
  assert.equal(home.data.total, load('pve').tasks.length)
  assert(!view('home', home.data).includes('攻略问答'))
  const input = (field, value) => home.input({ currentTarget: { dataset: { field } }, detail: { value } })
  const change = (field, index) => home.change({ currentTarget: { dataset: { field, index } } })
  input('kappa', true)
  assert.equal(home.data.total, 11)
  input('query', '收藏家')
  assert.match(view('home', home.data), /收藏家/)
  const detail = page('detail')
  detail.onLoad({ mode: 'pve', kind: 'tasks', id: home.data.rows[0].id })
  assert.match(view('detail', detail.data), /Fence/)
  assert(detail.data.links.length > 4)
  change('mode', 2)
  input('kappa', false)
  input('season', true)
  assert(home.data.total >= 17)
  change('tab', 1)
  input('usage', 3)
  input('fir', true)
  assert.equal(home.data.total, 44)
  home.onReachBottom()
  assert.equal(home.data.rows.length, 44)
  assert.match(view('home', home.data), /必留/)
  for (const [index, kind] of [
    [1, 'items'],
    [2, 'hideout'],
    [3, 'guides'],
  ]) {
    change('tab', index)
    detail.onLoad({ mode: 'pvps', kind, id: home.data.rows[0].id })
    assert(detail.data.sections.length > 0)
    if (kind === 'items') assert.match(view('detail', detail.data), /留卖建议/)
  }
  change('tab', 4)
  assert.equal(home.data.modGlobals.length, 6)
  assert.equal(home.data.modPersonals.length, 56)
  const kappaPerk = home.data.modPersonals.find((p) => p.name === 'Kappa 协议')
  home.toggleMod({ currentTarget: { dataset: { id: kappaPerk.id } } })
  assert.equal(home.data.modBalance, -8)
  assert.equal(home.data.modValid, false)
  assert.match(view('home', home.data), /已互斥/)
  home.randomMod()
  assert.equal(home.data.modValid, true)
  home.clearMod()
  assert.equal(home.data.modSelected.length, 0)
  change('tab', 5)
  assert(home.data.total >= 180)
  input('query', 'M855A1')
  assert(home.data.total >= 1)
  detail.onLoad({ mode: 'pvps', kind: 'ammo', id: home.data.rows[0].id })
  assert.match(view('detail', detail.data), /穿甲值/)
  change('tab', 6)
  assert(home.data.total >= 15)
  input('query', '末路')
  assert.equal(home.data.total, 1)
  detail.onLoad({ mode: 'pvps', kind: 'maps', id: home.data.rows[0].id })
  assert.match(view('detail', detail.data), /Povodyr/)
  const qa = page('qa')
  qa.onLoad({ mode: 'pve' })
  assert.match(view('qa', qa.data), /问答未开放/)
  mini('config').ENABLE_AI_QA = true
  global.getApp = () => ({ globalData: { cloudReady: true } })
  qa.onLoad({ mode: 'pvps' })
  assert.match(view('qa', qa.data), /提交问题/)
  qa.input({ detail: { value: 'UNTAR 电台' } })
  global.wx.cloud = {
    callFunction: async ({ name, data }) => {
      assert.equal(name, 'guide')
      assert.equal(data.mode, 'pvps')
      return { result: { text: '电台答复' } }
    },
  }
  await qa.ask()
  assert.equal(qa.data.answer, '电台答复')
  mini('config').ENABLE_AI_QA = false
})
test('release uploads, incremental card cache, source validation and AI identity', async () => {
  const files = {}
  let current,
    called = 0,
    user,
    admin = true,
    stored
  const env = { WX_APP_ID: 'unit-test', AI_MODEL: 'hy4-flash', ENABLE_AI_QA: 'false' }
  const cloud = {
    init() {},
    getWXContext: () => (admin ? {} : { SOURCE: 'wx_client', APPID: env.WX_APP_ID, OPENID: 'test' }),
    uploadFile: async ({ cloudPath, fileContent }) => {
      files[cloudPath] = fileContent
      return { fileID: cloudPath }
    },
    downloadFile: async ({ fileID }) => ({ fileContent: files[fileID] }),
    database: () => ({
      collection: () => ({
        doc: () => ({
          set: ({ data }) => {
            current = structuredClone(data)
          },
          get: () => ({ data: current }),
        }),
      }),
    }),
    createNewInstance: (opts) => {
      user = opts.user
      return {
        ai: () => ({
          createModel: (provider) => {
            assert.equal(provider, 'cloudbase')
            return {
              generateText: async ({ model, messages }) => {
                called++
                assert.equal(model, env.AI_MODEL)
                assert(Buffer.byteLength(JSON.stringify(messages)) <= 6000)
                assert.match(messages[0].content, /收藏家/)
                return { text: 'ok' }
              },
            }
          },
        }),
      }
    },
  }
  const source = readFileSync(root + '/../cloudfunctions/syncData/index.js', 'utf8')
  const sync = {}
  new Function('require', 'exports', 'process', source)(
    (key) => (key === 'wx-server-sdk' ? cloud : load),
    sync,
    { env: { SYNC_TOKEN: 'x'.repeat(32) } }
  )
  assert((await sync.main({})).error)
  await sync.main({ token: 'x'.repeat(32) })
  assert.equal(Object.keys(files).length, 3)
  const guide = createGuide(cloud, env)
  const ask = { action: 'ask', mode: 'pve', question: '收藏家怎么做？' }
  const ctx = { requestId: 'test' }
  assert.match((await guide(ask, ctx)).error, /直接调用/)
  admin = false
  assert((await sync.main({ token: 'x'.repeat(32) })).error)
  assert.match((await guide(ask, ctx)).error, /未开放/)
  env.ENABLE_AI_QA = 'true'
  assert((await guide({ ...ask, question: 'x'.repeat(301) }, ctx)).error)
  assert.equal(called, 0)
  for (const model of ['hy4', 'hy4-flash', 'deepseek-v4.1-flash-1214']) {
    env.AI_MODEL = model
    assert.equal((await guide(ask, ctx)).text, 'ok')
    assert.equal(user.event, ask)
    assert.equal(user.context, ctx)
  }
  env.AI_MODEL = 'invalid'
  assert((await guide(ask, ctx)).error)
  assert.equal(called, 3)
  assert.equal(
    (await guide({ action: 'search', query: '收藏家', tool: 'search_tasks' })).results[0].name,
    '收藏家'
  )
  assert.equal(
    (await guide({ action: 'search', query: '海关', tool: 'plan_map_route' })).routes[0].map,
    '海关'
  )
  assert.equal(
    (await guide({ action: 'search', query: 'Kappa', tool: 'get_s2_modifiers', selected: ['Kappa 协议'] }))
      .validation.balance,
    -8
  )
  assert.equal(
    (await guide({ action: 'search', query: '末路', tool: 'get_map_info' })).results[0].duration,
    45
  )
  assert((await guide({ action: 'search', query: 'M855A1', tool: 'search_ammo', min_pen: 40 })).total >= 1)
  assert((await guide({ action: 'search', query: 'LEDX', tool: 'search_crafts', role: 'output' })).total >= 1)
  assert(
    (await guide({ action: 'search', query: 'UNTAR', tool: 'search_barters', trader: 'Peacekeeper' }))
      .total >= 1
  )
  assert.equal(
    (await guide({ action: 'search', query: 'Prapor', tool: 'get_traders_and_prestige' })).traders.length,
    1
  )
  const store = mini('store')
  store.load('pve')
  current.manifest.syncedAt = '2099-01-01T00:00:00Z'
  current.manifest.guides[0].versionHash = 'updated'
  current.guides[0].title = '更新的攻略'
  global.wx = {
    setStorageSync: (k, c) => {
      stored = c
    },
    cloud: {
      callFunction: async ({ data }) => {
        const result = await guide(data)
        assert.equal(result.changed.length, 1)
        return { result }
      },
    },
  }
  assert(await store.refresh())
  assert.equal(stored.guides.length, load('pve').guides.length)
  assert.equal(store.load('pve').guides[0].title, '更新的攻略')
})
