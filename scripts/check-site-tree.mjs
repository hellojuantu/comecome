import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { createBackupSnapshot, prepareSyncCatalog, readBackup, readDriveSnapshot, serializeDriveSnapshot, writeBackup, writeDriveFile, writeStoredSettings } from '../src/domain/backup.ts'
import { normalizeSettings } from '../src/domain/settings.ts'
import { addCategory, addGroup, addSite, deleteSite, readSiteTree, updateSite } from '../src/domain/site-tree.ts'

function sample() {
  return [{
    id: 1,
    name: '日常',
    groupList: [
      { id: 10, name: '社交', siteList: [{ id: 100, name: '微博', url: 'https://weibo.com/' }] },
      { id: 11, name: '资讯', siteList: [{ id: 110, name: '腾讯网', url: 'https://www.qq.com/' }] },
    ],
  }]
}

const added = sample()
addSite(added, 0, 1, { id: 111, name: '新浪', url: 'sina.com.cn', favicon: '' })
assert.equal(added[0].groupList[1].siteList.length, 2)
assert.equal(added[0].groupList[1].siteList[1].url, 'https://sina.com.cn')
assert.equal(added[0].groupList[0].siteList.length, 1)

const edited = sample()
updateSite(edited, 0, 0, 0, { id: 100, name: '微博', url: 'https://weibo.com/', bgColor: '#111111' })
updateSite(edited, 0, 1, 0, { id: 110, name: '腾讯', url: 'https://www.qq.com/' })
updateSite(edited, 0, 0, 0, { name: '微博热搜' })
assert.equal(edited[0].groupList[0].siteList[0].bgColor, '#111111')
assert.equal(edited[0].groupList[0].siteList[0].name, '微博热搜')
assert.equal(edited[0].groupList[0].siteList[0].url, 'https://weibo.com/')
assert.equal(edited[0].groupList[1].siteList[0].name, '腾讯')

const validAddresses = sample()
assert.equal(addSite(validAddresses, 0, 1, { name: 'Lab', url: 'localhost:3000/demo', favicon: 'icons/lab.png' }), undefined)
assert.equal(validAddresses[0].groupList[1].siteList[1].url, 'https://localhost:3000/demo')
assert.equal(updateSite(validAddresses, 0, 1, 1, { url: ' HTTP://example.com:3000/?query=red%20desk ' }), undefined)
assert.equal(validAddresses[0].groupList[1].siteList[1].url, 'HTTP://example.com:3000/?query=red%20desk')
assert.deepEqual(readSiteTree(validAddresses), validAddresses)

const rejected = sample()
for (const url of ['https://', 'http:/example.com', 'ftp://example.com', 'mailto:someone@example.com']) {
  assert.equal(addSite(rejected, 0, 0, { name: 'Invalid', url }), 'url')
  assert.equal(updateSite(rejected, 0, 0, 0, { name: 'Invalid', url }), 'url')
}
assert.equal(addSite(rejected, 0, 0, { name: 'Invalid', url: 'example.com', favicon: 'javascript:alert(1)' }), 'favicon')
assert.equal(updateSite(rejected, 0, 0, 0, { url: 'example.com', favicon: 'https://' }), 'favicon')
assert.deepEqual(rejected, sample())

const created = sample()
addSite(created, 0, 0, { name: '豆瓣', url: 'douban.com', favicon: '' })
assert.equal(typeof created[0].groupList[0].siteList[1].id, 'number')
addSite(created, 0, 0, { id: 42, name: '贴吧', url: 'tieba.baidu.com', favicon: '' })
assert.equal(created[0].groupList[0].siteList[2].id, 42)
addGroup(created, 0, { name: '工具', siteList: [] })
assert.equal(typeof created[0].groupList[2].id, 'number')
addGroup(created, 0, { id: 77, name: '云', siteList: [] })
assert.equal(created[0].groupList[3].id, 77)
addCategory(created, { name: '设计', groupList: [] })
assert.equal(typeof created[1].id, 'number')
addCategory(created, { id: 9, name: '生活', groupList: [] })
assert.equal(created[2].id, 9)

const devices = [sample(), sample()]
for (const catalog of devices)
  addSite(catalog, 0, 0, { name: 'Offline addition', url: 'offline.example' })
assert.notEqual(devices[0][0].groupList[0].siteList.at(-1).id, devices[1][0].groupList[0].siteList.at(-1).id)

const sameMillisecond = sample()
const clock = mock.method(Date, 'now', () => 100)
try {
  addSite(sameMillisecond, 0, 0, { name: 'One', url: 'one.example' })
  addSite(sameMillisecond, 0, 0, { name: 'Two', url: 'two.example' })
  addGroup(sameMillisecond, 0, { name: 'New group', siteList: [] })
  addCategory(sameMillisecond, { name: 'New category', groupList: [] })
}
finally {
  clock.mock.restore()
}
const generated = [
  ...sameMillisecond[0].groupList[0].siteList.slice(1).map(site => site.id),
  sameMillisecond[0].groupList[2].id,
  sameMillisecond[1].id,
]
assert.equal(new Set([1, 10, 100, 11, 110, ...generated]).size, 9)

const children = []
addCategory(children, { name: 'Imported', groupList: [{ id: 1, name: 'Docs', siteList: [{ id: 2, name: 'Manual', url: 'https://docs.example' }] }] })
assert.ok(![1, 2].includes(children[0].id))
addGroup(children, 0, { name: 'Reading', siteList: [{ id: 4, name: 'Article', url: 'https://article.example' }] })
assert.ok(![1, 2, 4, children[0].id].includes(children[0].groupList[1].id))

const removed = sample()
deleteSite(removed, 0, 1, 0)
assert.equal(removed[0].groupList[1].siteList.length, 0)
assert.equal(removed[0].groupList[0].siteList.length, 1)

console.log('site tree check passed')

assert.equal(readSiteTree({ bad: true }), undefined)
assert.deepEqual(readSiteTree([]), [])
const relativeIcon = sample()
relativeIcon[0].groupList[0].siteList[0].favicon = 'icons/bookmark.png'
assert.deepEqual(readSiteTree(relativeIcon), relativeIcon)
relativeIcon[0].groupList[0].siteList[0].favicon = 'javascript:alert(1)'
assert.equal(readSiteTree(relativeIcon), undefined)

const inputCatalog = sample()
const duplicate = { ...inputCatalog[0].groupList[0].siteList[0], url: 'https://distinct.example' }
inputCatalog[0].groupList[0].siteList.push(duplicate)
const sync = createBackupSnapshot(prepareSyncCatalog(inputCatalog), normalizeSettings())
const syncedSites = sync.data[0].groupList[0].siteList
assert.notEqual(syncedSites[0].id, syncedSites[1].id)
assert.equal(syncedSites[1].url, duplicate.url)
assert.equal(duplicate.id, syncedSites[0].id)
assert.deepEqual(createBackupSnapshot(prepareSyncCatalog(sync.data), normalizeSettings()), sync)
assert.throws(() => readDriveSnapshot(JSON.stringify({ ...sync, data: inputCatalog })))
const reorderedKeys = JSON.parse(JSON.stringify(sync), (_, value) => {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return Object.fromEntries(Object.entries(value).reverse())
  return value
})
assert.equal(serializeDriveSnapshot(reorderedKeys), serializeDriveSnapshot(sync))
assert.deepEqual(readDriveSnapshot(serializeDriveSnapshot(sync)), sync)
assert.equal(prepareSyncCatalog(sync.data), sync.data)
assert.notEqual(prepareSyncCatalog(inputCatalog)[0].groupList[0].siteList[1].id, syncedSites[1].id)

for (const data of [undefined, [], sync.data]) {
  const snapshot = createBackupSnapshot(data, sync.settings)
  const hasCatalog = snapshot.data !== null
  const expected = { ...snapshot.settings, catalogSource: hasCatalog ? 'custom' : 'global' }
  const manual = writeBackup(snapshot)
  const drive = writeDriveFile(snapshot, {})
  assert.deepEqual(JSON.parse(writeStoredSettings(snapshot.settings, hasCatalog)), expected)
  for (const json of [manual, drive, serializeDriveSnapshot(snapshot)])
    assert.deepEqual(JSON.parse(json).settings, expected)
  assert.deepEqual(readBackup(manual), snapshot)
  assert.deepEqual(readDriveSnapshot(drive), snapshot)
}
