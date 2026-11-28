import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SITES_PER_GROUP, filterCatalog, restoreCatalogMetadata } from '../src/domain/catalog.ts'

const { data, previewGroups, dailyBookmarkIds } = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
function sites(tree) {
  return tree.flatMap(category => category.groupList.flatMap(group => group.siteList))
}
const presetSites = sites(data)
const urls = presetSites.map(site => site.url)
assert.equal(new Set(urls).size, urls.length)
for (const locale of ['en', 'zh-CN']) {
  const picks = dailyBookmarkIds[locale]
  assert.ok(picks.length > 0, `Add at least one daily bookmark for ${locale}`)
  assert.equal(new Set(picks).size, picks.length, `Duplicate daily bookmark in ${locale}`)
  for (const id of picks)
    assert.equal(presetSites.filter(site => site.id === id).length, 1, `Daily bookmark ${id} must identify a single preset site`)
}
for (const source of ['mainland', 'global']) {
  const edition = filterCatalog(data, source)
  const visible = sites(edition)
  assert.equal(edition.length, 3)
  assert.ok(edition.every(category => category.groupList.length > previewGroups))
  assert.ok(edition.every(category => category.groupList.every(group => group.siteList.length === SITES_PER_GROUP)))
  assert.ok(visible.every(site => !site.region || site.region === source))
  assert.equal(edition[0].groupList[0].enName, 'AI')
}

const legacy = structuredClone(data)
const oldRow = legacy[0].groupList[0]
const original = oldRow.siteList[0]
const custom = { ...original, url: 'https://example.com/custom' }
delete custom.region
oldRow.siteList[0] = custom
const raw = structuredClone(data[0])
const known = raw.groupList[0].siteList[0]
delete known.region
delete raw.enName
const recovered = restoreCatalogMetadata([raw], data)[0]
assert.equal(recovered.enName, data[0].enName)
assert.equal(recovered.groupList[0].siteList[0].region, original.region)
assert.equal(restoreCatalogMetadata([legacy[0]], data)[0].groupList[0].siteList[0].region, undefined)
const social = structuredClone(data[0].groupList.find(group => group.enName === 'Social'))
const moved = social.siteList.pop()
const numbered = {
  id: social.id + 1,
  name: `${social.name} 2`,
  enName: 'Social 2',
  siteList: [{ id: 68, name: 'My bookmark', url: 'https://example.com/my' }, moved],
}
const saved = [{ ...data[0], groupList: [numbered, social] }]
const expected = structuredClone(saved)
assert.deepEqual(restoreCatalogMetadata(saved, data), expected)
console.log('catalog check passed')
