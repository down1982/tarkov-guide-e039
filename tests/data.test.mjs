import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate, readGuides, buildLinks } from '../packages/data-pipeline/validate.mjs'
import { supplement } from '../packages/data-pipeline/season.mjs'

const data = Object.fromEntries(
  [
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
  ].map((key) => [key, JSON.parse(readFileSync('data/generated/' + key + '.json', 'utf8'))])
)
test('snapshot integrity, guides and links', async () => {
  validate(data)
  assert.deepEqual(data.guides, await readGuides())
  assert.equal(buildLinks(data.manifest), readFileSync('data/llms.txt', 'utf8'))
  for (const mode of Object.keys(data.tasks)) {
    const collector = data.tasks[mode].find((t) => t.slug === 'collector')
    assert.equal(collector.traders.filter((t) => t.value === 4).length, 7)
    assert(collector.traders.some((t) => t.trader === 'Fence' && t.value === 3))
    for (const i of data.items[mode]) {
      assert.equal(
        i.fir,
        i.uses.some((u) => u.fir)
      )
      assert(!i.uses.some((u) => u.type === 'sellItem'))
    }
    assert(data.tasks[mode].some((t) => t.season) === (mode === 'pvps'))
    assert(data.maps[mode].length >= 15)
    assert(data.ammo[mode].length >= 180)
    assert(data.crafts[mode].length >= 200)
    assert(data.barters[mode].length >= 500)
    assert(data.traders[mode].length >= 10)
  }
  assert(data.prestige.pve.length >= 6)
  assert(data.prestige.pvp.length >= 6)
})
test('upstream task wins and supplemental edge follows its ID', () => {
  const rows = [{ id: 'api', slug: 'lay-the-cable' }]
  supplement(rows)
  supplement(rows)
  assert.equal(rows.length, 17)
  assert.equal(rows.find((t) => t.slug === 'rerouting').requires[0].task, 'api')
})

test('item usage retains the exact source requirement for every mode', () => {
  for (const mode of Object.keys(data.manifest.modes)) {
    const tasks = new Map(data.tasks[mode].map((row) => [row.id, row]))
    const stations = new Map(data.hideout[mode].map((row) => [row.id, row]))
    for (const item of data.items[mode])
      for (const use of item.uses) {
        let source
        if (use.usage === 'hideout') {
          const level = stations.get(use.id).levels.find((l) => l.level === use.level)
          source = level.materials.find((m) => m.id === item.id)
          assert.equal(use.count, source.count)
          assert.equal(use.fir, !!source.fir)
        } else if (use.usage === 'key') {
          const task = tasks.get(use.id)
          assert(task && (task.keys || []).includes(item.name))
          assert.equal(use.fir, false)
        } else {
          source = tasks.get(use.id).objectives[use.index]
          assert(source.items.includes(item.id))
          assert.equal(source.type, use.type)
          assert.equal(use.count, source.count)
          assert.equal(use.fir, !!source.fir)
        }
      }
  }
})
