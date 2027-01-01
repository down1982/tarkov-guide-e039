import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

export async function readGuides() {
  const guides = []
  for (const file of (await readdir('data/guides')).sort()) {
    if (!file.endsWith('.md')) continue
    const md = (await readFile('data/guides/' + file, 'utf8')).replaceAll('\r', '')
    const [, meta, body] = md.split(/^---\n/m)
    const fields = Object.fromEntries(
      meta
        .trim()
        .split('\n')
        .map((line) => line.split(': '))
    )
    const sections = body
      .trim()
      .split(/^## /m)
      .slice(1)
      .map((s) => {
        const [heading, ...lines] = s.trim().split('\n')
        return { heading, text: lines.join('\n') }
      })
    assert(fields.version && fields.title && sections.length && sections.every((s) => s.text), file)
    guides.push({
      id: file.slice(0, -3),
      ...fields,
      tags: fields.tags.split(','),
      modes: fields.modes.split(','),
      sections,
    })
  }
  return guides
}

export function buildLinks(m) {
  const root = 'https://raw.githubusercontent.com/down1982/tarkov-guide-e039/main/data/'
  return [
    '# Tarkov Guide e039',
    '',
    '> EFT ' +
      m.gameVersion +
      ' 全维度中文攻略与三模式标准数据，来源 tarkov.dev。按 pve / pvp / pvps 选取对应分区，补充任务标有 source=supplement。覆盖任务/前置/钥匙、全核心物品物价与留卖建议、藏身处设施与 FIR 制造、商人 LL1–LL4 门槛与兑换、地图 Boss/撤离/转移、弹药穿甲肉伤、声望转生及赛季 2 词条互斥校验。',
    '',
    '## 数据集',
    '',
    ...[
      'manifest',
      'tasks',
      'items',
      'hideout',
      'maps',
      'ammo',
      'traders',
      'prestige',
      'crafts',
      'barters',
      'search-index',
      'guides',
      'season-modifiers',
    ].map((n) => '- [' + n + '](' + root + 'generated/' + n + '.json)'),
    '- [aliases_zh](' + root + 'aliases_zh.json)',
    '',
    '## 攻略',
    '',
    ...m.guides.map((g) => '- [' + g.title + '](' + root + 'guides/' + g.id + '.md) ' + g.version),
    '',
    '## Remote MCP（公开只读 · 数据 + 战前规划 + 可视化指引）',
    '',
    '- 端点：部署域名 + `/mcp`（Streamable HTTP，只读零鉴权）',
    '- 工具（15）：`build_pre_raid_plan`（全维度自适应战前与下一步规划）、`render_visual_guide`（Mermaid 拓扑/穿甲天梯/留卖决策卡）、`plan_map_route`、`get_meta_manifest`、`search_tasks`、`get_task_detail`、`search_items`、`get_hideout_requirements`、`search_guides`、`get_s2_modifiers`、`get_map_info`、`search_ammo`、`search_crafts`、`search_barters`、`get_traders_and_prestige`',
    '- 内置指引 Prompts（5）：`pre_raid_planner`、`raid_prep_brief`、`loot_keep_or_sell`、`ammo_ballistics_chart`、`s2_modifier_loadout`',
    '',
  ].join('\n')
}

export function validate(data) {
  const { manifest, guides } = data
  assert(guides.length >= 5)
  const season = data['season-modifiers']
  assert(season && Array.isArray(season.global) && Array.isArray(season.personal), 'Missing season modifiers')
  assert(season.global.length >= 6 && season.personal.length >= 50, 'Season modifiers incomplete')
  const perkMap = new Map(season.personal.map((p) => [p.id, p]))
  assert.equal(perkMap.size, season.personal.length, 'Duplicate personal modifier IDs')
  const pairs = new Set()
  for (const p of season.personal) {
    assert(p.name && p.description && Number.isInteger(p.points) && p.points !== 0, 'Invalid perk ' + p.id)
    assert.equal(p.type, p.points < 0 ? 'positive' : 'negative', 'Perk type mismatch ' + p.id)
    for (const ex of p.exclusive) {
      assert(perkMap.has(ex) && ex !== p.id, 'Invalid exclusive reference ' + p.id + ' -> ' + ex)
      assert(perkMap.get(ex).exclusive.includes(p.id), 'Asymmetric exclusive edge ' + p.id + ' <-> ' + ex)
      pairs.add([p.id, ex].sort().join('|'))
    }
  }
  const kappaPerk = season.personal.find((p) => /kappa protocol/i.test(p.en))
  assert(kappaPerk && kappaPerk.points === -8, 'Review S2 Kappa Protocol perk points against new data')
  if (manifest.season) {
    assert.equal(manifest.season.global, season.global.length)
    assert.equal(manifest.season.personal, season.personal.length)
    assert.equal(manifest.season.conflictPairs, pairs.size)
  }

  for (const mode of ['pve', 'pvp', 'pvps']) {
    const tasks = data.tasks[mode],
      items = data.items[mode],
      stations = data.hideout[mode],
      maps = data.maps[mode],
      ammo = data.ammo[mode],
      traders = data.traders[mode],
      prestige = data.prestige[mode],
      crafts = data.crafts[mode],
      barters = data.barters[mode]
    const stats = manifest.modes[mode]
    assert(
      stats.upstream >= 400 &&
        items.length > 1200 &&
        stations.length >= 25 &&
        maps.length >= 15 &&
        ammo.length >= 150 &&
        traders.length >= 8 &&
        crafts.length >= 150 &&
        barters.length >= 300,
      mode + ' incomplete'
    )
    assert.equal(stats.tasks, tasks.length)
    assert.equal(stats.items, items.length)
    assert.equal(stats.hideout, stations.length)
    assert.equal(stats.maps, maps.length)
    assert.equal(stats.ammo, ammo.length)
    assert.equal(stats.traders, traders.length)
    assert.equal(stats.prestige, prestige.length)
    assert.equal(stats.crafts, crafts.length)
    assert.equal(stats.barters, barters.length)
    const ids = (rows) => new Set(rows.map((x) => x.id))
    const taskIds = ids(tasks),
      itemIds = ids(items),
      stationIds = ids(stations)
    for (const rows of [tasks, items, stations]) {
      assert.equal(rows.length, ids(rows).size)
      for (const r of rows)
        assert(r.name && r.id && data['search-index'][mode][r.id], mode + ' label ' + r.id)
    }
    for (const t of tasks) {
      assert(
        t.requires.every((r) => taskIds.has(r.task)),
        t.id
      )
      assert(
        t.objectives.every((o) => o.type && o.text && (!o.items || o.items.every((id) => itemIds.has(id)))),
        t.id
      )
      if (t.maps) assert(Array.isArray(t.maps) && t.maps.every((x) => typeof x === 'string' && x), t.id)
      if (t.keys) assert(Array.isArray(t.keys) && t.keys.every((x) => typeof x === 'string' && x), t.id)
    }
    for (const i of items) {
      assert(
        (i.uses.length > 0 || i.loot === true) &&
          i.uses.every((u) => (u.usage === 'hideout' ? stationIds.has(u.id) : taskIds.has(u.id))),
        i.id
      )
      assert(Number.isInteger(i.slots) && i.slots >= 1, mode + ' slots ' + i.id)
      assert(i.flea === null || (Number.isInteger(i.flea) && i.flea > 0), mode + ' flea ' + i.id)
      if (i.trader) assert(i.trader.name && Number.isInteger(i.trader.price) && i.trader.price > 0, i.id)
    }
    const eolMap = maps.find((m) => m.slug === 'end-of-the-line')
    assert(
      eolMap && eolMap.bosses.some((b) => /povodyr/i.test(b.name)),
      mode + ' missing End of the Line map/boss'
    )
    for (const a of ammo) {
      assert(
        a.id && a.name && a.caliber && Number.isInteger(a.dmg) && Number.isInteger(a.pen),
        mode + ' ammo ' + a.id
      )
    }
    const collector = tasks.find((t) => t.slug === 'collector')
    assert(
      collector?.kappa && collector.level === 42 && stats.kappa === 11,
      'Review Kappa guide against new data'
    )
    assert.equal(items.filter((i) => i.uses.some((u) => u.usage === 'collector' && u.fir)).length, 44)
  }
}
