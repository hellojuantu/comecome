import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filterCatalog, mergeCatalog, restoreCatalogMetadata, SITES_PER_GROUP } from '../src/domain/catalog.ts'

const { data, previewGroups } = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
const sites = tree => tree.flatMap(category => category.groupList.flatMap(group => group.siteList))
const urls = sites(data).map(site => site.url)
assert.equal(new Set(urls).size, urls.length)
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
const { data: augmented, added } = mergeCatalog(legacy, data, 'all')
assert.equal(added, 1)
assert.equal(augmented[0].groupList.length, legacy[0].groupList.length)
assert.equal(augmented[0].groupList[0].siteList.length, oldRow.siteList.length + 1)
assert.ok(sites(augmented).some(site => site.url === custom.url))
assert.ok(sites(augmented).some(site => site.url === original.url))
assert.equal(mergeCatalog(augmented, data, 'all').added, 0)
const raw = structuredClone(data[0])
const known = raw.groupList[0].siteList[0]
delete known.region
delete raw.enName
const recovered = restoreCatalogMetadata([raw], data)[0]
assert.equal(recovered.enName, data[0].enName)
assert.equal(recovered.groupList[0].siteList[0].region, original.region)
assert.equal(restoreCatalogMetadata([legacy[0]], data)[0].groupList[0].siteList[0].region, undefined)
const savedWithExtras = structuredClone(data[0])
const social = savedWithExtras.groupList.find(group => group.enName === 'Social')
const moved = social.siteList.pop()
savedWithExtras.groupList.push({
  id: social.id + 1,
  name: `${social.name} 2`,
  enName: 'Social 2',
  siteList: [moved],
}, {
  id: 67,
  name: `${social.name} 2`,
  enName: 'Social 2',
  siteList: [{ id: 68, name: 'My bookmark', url: 'https://example.com/my' }],
})
const migrated = restoreCatalogMetadata([savedWithExtras], data)[0]
assert.deepEqual(migrated.groupList.find(group => group.id === social.id).siteList.at(-1), moved)
assert.equal(migrated.groupList.some(group => group.id === social.id + 1), false)
assert.equal(migrated.groupList.some(group => group.id === 67), true)
console.log('catalog check passed')
