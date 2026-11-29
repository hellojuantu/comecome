import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { SITES_PER_GROUP } from '../src/domain/catalog.ts'

const { data, previewGroups, dailyBookmarkIds, dailyImages, aiGroupId } = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
function sites(tree) {
  return tree.flatMap(category => category.groupList.flatMap(group => group.siteList))
}
const presetSites = sites(data)
const urls = presetSites.map(site => site.url)
assert.equal(new Set(urls).size, urls.length)
const ids = new Set(presetSites.map(site => site.id))
assert.equal(ids.size, presetSites.length)
assert.ok(dailyBookmarkIds.length > 0)
assert.equal(new Set(dailyBookmarkIds).size, dailyBookmarkIds.length)
for (const id of dailyBookmarkIds)
  assert.ok(ids.has(id), `Daily bookmark ${id} must identify a preset site`)
assert.ok(dailyImages.length > 1)
assert.equal(new Set(dailyImages).size, dailyImages.length)
for (const image of dailyImages) {
  assert.match(image, /^\/img\/[\w-]+\.jpg$/)
  assert.ok(statSync(new URL(`../public${image}`, import.meta.url)).isFile(), `Missing daily image ${image}`)
}

assert.equal(data.length, 3)
assert.ok(data.every(category => category.groupList.length > previewGroups))
assert.ok(data.every(category => category.groupList.every(group => group.siteList.length === SITES_PER_GROUP)))
assert.equal(data[0].groupList[0].enName, 'AI')
assert.equal(data[0].groupList[0].id, aiGroupId)

console.log('catalog check passed')
