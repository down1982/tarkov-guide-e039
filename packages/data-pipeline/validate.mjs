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
      ' 中文攻略，来源 tarkov.dev。按 pve / pvp / pvps 选取对应分区，补充任务标有 source=supplement。',
    '',
    '## 数据集',
    '',
    ...['manifest', 'tasks', 'items', 'hideout', 'search-index', 'guides'].map(
      (n) => '- [' + n + '](' + root + 'generated/' + n + '.json)'
    ),
    '',
    '## 攻略',
    '',
    ...m.guides.map((g) => '- [' + g.title + '](' + root + 'guides/' + g.id + '.md) ' + g.version),
    '',
  ].join('\n')
}

export function validate(data) {
  const { manifest, guides } = data
  assert(guides.length >= 3)
  for (const mode of ['pve', 'pvp', 'pvps']) {
    const tasks = data.tasks[mode],
      items = data.items[mode],
      stations = data.hideout[mode]
    const stats = manifest.modes[mode]
    assert(stats.upstream >= 400 && items.length > 300 && stations.length >= 25, mode + ' incomplete')
    assert.equal(stats.tasks, tasks.length)
    assert.equal(stats.items, items.length)
    assert.equal(stats.hideout, stations.length)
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
    }
    for (const i of items)
      assert(
        i.uses.length &&
          i.uses.every((u) => (u.usage === 'hideout' ? stationIds.has(u.id) : taskIds.has(u.id))),
        i.id
      )
    const collector = tasks.find((t) => t.slug === 'collector')
    assert(
      collector?.kappa && collector.level === 42 && stats.kappa === 11,
      'Review Kappa guide against new data'
    )
    assert.equal(items.filter((i) => i.uses.some((u) => u.usage === 'collector' && u.fir)).length, 44)
  }
}
