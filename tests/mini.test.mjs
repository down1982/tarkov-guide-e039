import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import compiler from 'miniprogram-compiler'
import { snapshot } from '../packages/shared/snapshot.mjs'
import { createGuide } from '../apps/miniprogram/cloudfunctions/guide/service.js'

const require = createRequire(import.meta.url)
const root = path.resolve('apps/miniprogram/miniprogram')
const mini = (p) => require(path.join(root, p))
const coreLoad = mini('generated/snapshot')
const subRecipes = mini('sub/generated/recipes')
const cloudFull = require(path.resolve('apps/miniprogram/cloudfunctions/syncData/snapshot.js'))

function dirSize(dir, skip = new Set()) {
  let bytes = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const p = path.join(dir, entry.name)
    bytes += entry.isDirectory() ? dirSize(p) : statSync(p).size
  }
  return bytes
}

const loadPage = (relPath) => {
  let result
  global.Page = (obj) => {
    result = obj
  }
  const target = path.join(root, relPath, 'index.js')
  delete require.cache[target]
  require(target)
  result.setData = (data) => Object.assign(result.data, data)
  return result
}

test('split offline packs round trip all three modes, keep main < 1.3 MiB and sub < 0.6 MiB', () => {
  for (const m of ['pve', 'pvp', 'pvps']) {
    const expected = snapshot(m)
    assert.deepEqual(cloudFull(m), expected)
    assert.deepEqual({ ...coreLoad(m), ...subRecipes(m) }, expected)
  }
  const mainBytes = dirSize(root, new Set(['sub']))
  const subBytes = dirSize(path.join(root, 'sub'))
  assert(mainBytes < 1.3 * 1024 * 1024, 'main package bytes=' + mainBytes)
  assert(subBytes < 0.6 * 1024 * 1024, 'sub package bytes=' + subBytes)
  assert(mainBytes + subBytes < 2 * 1024 * 1024)
  for (const f of ['query', 'context', 'planner'])
    assert(
      readFileSync('packages/shared/' + f + '.js').equals(
        readFileSync(root + '/../cloudfunctions/guide/' + f + '.js')
      )
    )
})

test('native 4-tabBar + subpackage WXML/WXSS compilation, route, progress, recipes, share and disabled QA', async () => {
  const appCfg = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'))
  assert.equal(appCfg.window.navigationBarBackgroundColor, '#0d1014')
  assert.equal(appCfg.window.backgroundColor, '#0d1014')
  assert.equal(appCfg.tabBar.list.length, 4)
  assert.equal(appCfg.subpackages[0].root, 'sub')
  assert(existsSync(path.join(root, 'assets/brand-72.png')))
  assert(existsSync(path.resolve('apps/miniprogram/release-assets/avatar-144.png')))
  for (const item of appCfg.tabBar.list) {
    assert(existsSync(path.join(root, item.iconPath)), item.iconPath)
    assert(existsSync(path.join(root, item.selectedIconPath)), item.selectedIconPath)
  }

  const render = new Function('global', 'window', compiler.wxmlToJs(root))({}, {})
  const style = compiler.wxssToJs(root)
  assert(style.length > 500)
  new Function('global', style)
  const view = (relPath, data) => JSON.stringify(render(relPath + '/index.wxml')(data))

  const storage = new Map()
  let lastNav = null
  global.getApp = () => ({ globalData: { cloudReady: false } })
  global.wx = {
    getStorageSync: (k) => (storage.has(k) ? storage.get(k) : null),
    setStorageSync: (k, v) => storage.set(k, v),
    navigateTo: (o) => {
      lastNav = o.url
    },
    redirectTo: (o) => {
      lastNav = o.url
    },
    switchTab: (o) => {
      lastNav = o.url
    },
    navigateBack: () => {},
  }

  const store = mini('store')
  store.resetMemory()

  // 1. Tab 1: Home (Tasks + Map Route)
  const home = loadPage('pages/home')
  home.onLoad()
  assert.equal(home.data.total, coreLoad('pve').tasks.length)
  assert(!view('pages/home', home.data).includes('攻略问答'))
  home.input({ currentTarget: { dataset: { field: 'kappa' } }, detail: { value: true } })
  assert.equal(home.data.total, 11)
  home.input({ currentTarget: { dataset: { field: 'query' } }, detail: { value: '收藏家' } })
  assert.match(view('pages/home', home.data), /收藏家/)
  const collectorId = home.data.rows[0].id
  home.input({ currentTarget: { dataset: { field: 'kappa' } }, detail: { value: false } })
  home.input({ currentTarget: { dataset: { field: 'query' } }, detail: { value: '' } })
  const customsIdx = home.data.maps.indexOf('海关')
  assert(customsIdx > 0)
  home.input({ currentTarget: { dataset: { field: 'mapIndex' } }, detail: { value: customsIdx } })
  home.openRoute()
  assert.match(lastNav, /^\/sub\/pages\/route\/index\?mode=pve&map=/)

  // 2. Subpackage Route / Pre-Raid Planner page
  const routePage = loadPage('sub/pages/route')
  routePage.onLoad({ mode: 'pve', map: encodeURIComponent('海关') })
  assert(routePage.data.tasks.length > 0)
  assert(routePage.data.brief && routePage.data.brief.duration > 0)
  assert(routePage.data.ammoList.length > 0 && routePage.data.lootRadar.length > 0)
  const routeHtml = view('sub/pages/route', routePage.data)
  assert.match(routeHtml, /必带钥匙清单/)
  assert.match(routeHtml, /推荐弹药配装/)
  assert.match(routeHtml, /局内顺路 FIR 留物雷达/)
  routePage.pickOpt({ currentTarget: { dataset: { field: 'goalIndex' } }, detail: { value: 1 } })
  routePage.pickOpt({ currentTarget: { dataset: { field: 'styleIndex' } }, detail: { value: 3 } })
  assert.equal(routePage.data.goalIndex, 1)
  assert.equal(routePage.data.styleIndex, 3)
  assert.match(routePage.onShareAppMessage().path, /\/sub\/pages\/route\/index/)

  // 3. Subpackage Detail page (Task + Toggle Done -> clears collector item!)
  const detail = loadPage('sub/pages/detail')
  detail.onLoad({ mode: 'pve', kind: 'tasks', id: collectorId })
  assert.match(view('sub/pages/detail', detail.data), /Fence/)
  assert(detail.data.links.length > 4)
  assert.equal(detail.data.taskDone, false)
  detail.toggleTask()
  assert.equal(detail.data.taskDone, true)
  home.onShow()
  assert.equal(home.data.progressTasks, 1)

  // 4. Tab 2: Loot (Items filtered by progress + Ammo)
  const loot = loadPage('pages/loot')
  loot.onLoad()
  loot.input({ currentTarget: { dataset: { field: 'usage' } }, detail: { value: 3 } })
  loot.input({ currentTarget: { dataset: { field: 'fir' } }, detail: { value: true } })
  assert.equal(loot.data.total, 0)
  // Undo collector done and verify all 44 collector items return
  detail.toggleTask()
  loot.onShow()
  assert.equal(loot.data.total, 44)
  loot.onReachBottom()
  assert.equal(loot.data.rows.length, 44)
  assert.match(view('pages/loot', loot.data), /必留/)
  // Open LEDX detail and verify subpackage recipes (FIR crafts) are rendered!
  loot.input({ currentTarget: { dataset: { field: 'usage' } }, detail: { value: 0 } })
  loot.input({ currentTarget: { dataset: { field: 'fir' } }, detail: { value: false } })
  loot.input({ currentTarget: { dataset: { field: 'query' } }, detail: { value: '大灯' } })
  detail.onLoad({ mode: 'pve', kind: 'items', id: loot.data.rows[0].id })
  const itemHtml = view('sub/pages/detail', detail.data)
  assert.match(itemHtml, /留卖建议/)
  assert.match(itemHtml, /藏身处 FIR 制造/)
  // Switch to Ammo subtab
  loot.changeSubTab({ currentTarget: { dataset: { index: 1 } } })
  assert(loot.data.total >= 180)
  loot.input({ currentTarget: { dataset: { field: 'query' } }, detail: { value: 'M855A1' } })
  assert(loot.data.total >= 1)
  detail.onLoad({ mode: 'pve', kind: 'ammo', id: loot.data.rows[0].id })
  assert.match(view('sub/pages/detail', detail.data), /穿甲值/)

  // 5. Tab 3: Intel (Maps + Hideout + Traders/Prestige + Guides)
  const intel = loadPage('pages/intel')
  intel.onLoad()
  assert(intel.data.total >= 15)
  intel.input({ detail: { value: '末路' } })
  assert.equal(intel.data.total, 1)
  detail.onLoad({ mode: 'pve', kind: 'maps', id: intel.data.rows[0].id })
  assert.match(view('sub/pages/detail', detail.data), /Povodyr/)
  intel.changeSubTab({ currentTarget: { dataset: { index: 1 } } })
  intel.input({ detail: { value: '工作台' } })
  detail.onLoad({ mode: 'pve', kind: 'hideout', id: intel.data.rows[0].id })
  assert.match(view('sub/pages/detail', detail.data), /可制造 FIR 配方/)
  detail.toggleHideout({ currentTarget: { dataset: { level: 1 } } })
  assert.equal(detail.data.hideoutToggles[0].done, true)
  intel.changeSubTab({ currentTarget: { dataset: { index: 2 } } })
  assert.equal(intel.data.prestigeCount, 6)
  detail.onLoad({ mode: 'pve', kind: 'prestige', id: 'all' })
  assert.match(view('sub/pages/detail', detail.data), /Prestige 1/)
  detail.onLoad({ mode: 'pve', kind: 'traders', id: intel.data.rows[0].id })
  assert.match(view('sub/pages/detail', detail.data), /信任等级/)
  intel.changeSubTab({ currentTarget: { dataset: { index: 3 } } })
  assert(intel.data.total >= 4)
  detail.onLoad({ mode: 'pve', kind: 'guides', id: intel.data.rows[0].id })
  assert(detail.data.sections.length > 0)

  // 6. Tab 4: Season (S2 Modifiers + Shareable Build + Local Progress JSON + Disabled QA)
  const season = loadPage('pages/season')
  season.onLoad({})
  assert.equal(season.data.ai, false)
  assert(!view('pages/season', season.data).includes('攻略问答'))
  assert.equal(season.data.modGlobals.length, 6)
  assert.equal(season.data.modPersonals.length, 56)
  const kappaPerk = season.data.modPersonals.find((p) => p.name === 'Kappa 协议')
  season.toggleMod({ currentTarget: { dataset: { id: kappaPerk.id } } })
  assert.equal(season.data.modBalance, -8)
  assert.equal(season.data.modValid, false)
  assert.match(view('pages/season', season.data), /已互斥/)
  const share = season.onShareAppMessage()
  assert.match(share.path, /\/pages\/season\/index\?sel=/)
  season.randomMod()
  assert.equal(season.data.modValid, true)
  season.clearMod()
  assert.equal(season.data.modSelected.length, 0)
  // Offline JSON progress import & clear
  season.changeSubTab({ currentTarget: { dataset: { index: 1 } } })
  season.input({
    currentTarget: { dataset: { field: 'jsonInput' } },
    detail: { value: JSON.stringify({ tasksProgress: [{ id: collectorId, complete: true }] }) },
  })
  season.importJson()
  assert.equal(season.data.progressTasks, 1)
  season.clearProg()
  assert.equal(season.data.progressTasks, 0)

  // 7. Subpackage QA page (disabled vs enabled)
  const qa = loadPage('sub/pages/qa')
  qa.onLoad({ mode: 'pve' })
  assert.match(view('sub/pages/qa', qa.data), /问答未开放/)
  mini('config').ENABLE_AI_QA = true
  global.getApp = () => ({ globalData: { cloudReady: true } })
  season.onShow()
  assert.equal(season.data.ai, true)
  assert.match(view('pages/season', season.data), /攻略问答/)
  qa.onLoad({ mode: 'pvps' })
  assert.match(view('sub/pages/qa', qa.data), /提交问题/)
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
  store.resetMemory()
})

test('release uploads, incremental card cache, source validation, msgSecCheck and AI identity', async () => {
  const files = {}
  let current,
    called = 0,
    user,
    admin = true,
    stored,
    secSuggest = 'pass'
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
        openapi: {
          security: {
            msgSecCheck: async ({ openid, scene, version }) => {
              assert.equal(openid, 'test')
              assert.equal(scene, 2)
              assert.equal(version, 2)
              return { result: { suggest: secSuggest } }
            },
          },
        },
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
    (key) => (key === 'wx-server-sdk' ? cloud : cloudFull),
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
  // Verify msgSecCheck blocks risky inputs before invoking the AI model
  secSuggest = 'risky'
  assert.match((await guide(ask, ctx)).error, /内容安全/)
  assert.equal(called, 0)
  secSuggest = 'pass'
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
  const cloudPlan = await guide({
    action: 'search',
    mode: 'pve',
    tool: 'build_pre_raid_plan',
    player_level: 18,
    goal: 'kappa',
  })
  assert(cloudPlan.recommendedMap && cloudPlan.tasks.length > 0)
  const store = mini('store')
  store.resetMemory()
  store.load('pve')
  current.manifest.syncedAt = '2099-01-01T00:00:00Z'
  current.manifest.guides[0].versionHash = 'updated'
  current.guides[0].title = '更新的攻略'
  global.wx = {
    getStorageSync: () => null,
    setStorageSync: (k, c) => {
      if (k === 'e039.cards.v1') stored = c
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
  assert.equal(stored.guides.length, coreLoad('pve').guides.length)
  assert.equal(store.load('pve').guides[0].title, '更新的攻略')
  store.resetMemory()
})
