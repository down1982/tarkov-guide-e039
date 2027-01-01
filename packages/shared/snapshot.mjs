import { readFileSync } from 'node:fs'
export function snapshot(mode) {
  const read = (name) => JSON.parse(readFileSync('data/generated/' + name + '.json', 'utf8'))
  return {
    manifest: read('manifest'),
    guides: read('guides'),
    season: read('season-modifiers'),
    index: read('search-index')[mode],
    tasks: read('tasks')[mode],
    items: read('items')[mode],
    hideout: read('hideout')[mode],
  }
}
