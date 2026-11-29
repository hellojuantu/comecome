import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyBuiltInCatalog } from '../src/domain/preset.ts'
import { mergeBackups } from '../src/domain/sync-merge.ts'
import { normalizeSettings } from '../src/domain/settings.ts'

function site(id) {
  return { id, name: `Bookmark ${id}`, url: `https://site${id}.example/` }
}
function group(id, ...items) {
  return { id, name: `Group ${id}`, siteList: items.map(site) }
}
function category(id, ...groups) {
  return { id, name: `Category ${id}`, groupList: groups }
}
function backup(...categories) {
  return { version: 2, settings: normalizeSettings(), data: categories }
}
function groups(snapshot) {
  return snapshot.data[0].groupList
}
function sites(snapshot) {
  return groups(snapshot)[0].siteList
}
function ids(snapshot) {
  return sites(snapshot).map(site => site.id)
}
function permute(snapshot, ...items) {
  groups(snapshot)[0].siteList = items.map(site)
}

test('independent preferences and bookmarks converge, including edits on a moved bookmark', () => {
  const base = backup(category(1, group(1, 1, 2), group(2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  local.settings.theme = 'VastOcean'
  cloud.settings.locale = 'en'
  groups(local)[1].siteList.push(sites(local).shift())
  sites(cloud)[0].name = 'Renamed'
  sites(local).push(site(3))
  sites(cloud).push(site(4))
  const merged = mergeBackups(base, local, cloud)
  assert.equal(merged.settings.theme, 'VastOcean')
  assert.equal(merged.settings.locale, 'en')
  assert.deepEqual(groups(merged)[1].siteList, [{ ...site(1), name: 'Renamed' }])
  assert.deepEqual(ids(merged), [2, 3, 4])
  assert.deepEqual(mergeBackups(base, cloud, local), merged)
})

test('the saved cloud value wins only the fields both devices changed differently', () => {
  const base = backup(category(1, group(1, 1)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  local.settings.theme = 'VastOcean'
  cloud.settings.theme = 'EarlySpring'
  local.settings.locale = 'en'
  sites(local)[0].name = 'First'
  sites(cloud)[0].name = 'Second'
  sites(local)[0].url = 'https://edited.example/'
  sites(cloud)[0].tags = ['science']
  const merged = mergeBackups(base, local, cloud)
  assert.equal(merged.settings.locale, 'en')
  assert.equal(merged.settings.theme, 'EarlySpring')
  assert.deepEqual(sites(merged), [{ ...site(1), name: 'Second', url: 'https://edited.example/', tags: ['science'] }])
})

test('folder deletion retains edited items, their ancestors, and items moved out', () => {
  const base = backup(category(1, group(1, 1, 2, 3), group(2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  const [removed] = groups(local).splice(0, 1)
  groups(local)[0].siteList.push(removed.siteList[1])
  sites(cloud)[0].name = 'Edited inside folder'
  sites(cloud)[1].url = 'https://moved.example/'
  for (const [a, b] of [[local, cloud], [cloud, local]]) {
    const list = groups(mergeBackups(base, a, b))
    assert.deepEqual(list.map(group => group.id), [1, 2])
    assert.deepEqual(list[0].siteList, [{ ...site(1), name: 'Edited inside folder' }])
    assert.deepEqual(list[1].siteList, [{ ...site(2), url: 'https://moved.example/' }])
  }
})

test('a move survives deletion of the bookmark or its destination', () => {
  const base = backup(category(1, group(1), group(2, 1)))
  const moved = structuredClone(base)
  sites(moved).push(groups(moved)[1].siteList.pop())
  for (const deletion of ['bookmark', 'destination']) {
    const local = structuredClone(base)
    if (deletion === 'bookmark')
      groups(local)[1].siteList.pop()
    else
      groups(local).shift()
    for (const [a, b] of [[local, moved], [moved, local]])
      assert.deepEqual(mergeBackups(base, a, b), moved)
  }
})

test('deleting a whole category retains only new or reordered descendants and their ancestors', () => {
  const base = backup(category(1, group(1, 1, 2, 3, 4), group(2, 5)))
  const edited = structuredClone(base)
  permute(edited, 1, 3, 2, 4, 6)
  for (const [a, b] of [[backup(), edited], [edited, backup()]])
    assert.deepEqual(mergeBackups(base, a, b).data, [category(1, group(1, 3, 2, 6))])
})

test('deleting some children on one device is compatible with deleting their parent on the other', () => {
  const base = backup(category(1, group(1, 1, 2), group(2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  groups(local).shift()
  sites(cloud).pop()
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(result, local)
})

test('incompatible moves use the cloud destination and preserve bookmark edits', () => {
  const base = backup(category(1, group(1, 1), group(2), group(3)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  const moved = sites(local).pop()
  moved.name = 'On the move'
  groups(local)[1].siteList.push(moved)
  groups(cloud)[2].siteList.push(sites(cloud).pop())
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(groups(result).map(g => g.siteList), [[], [], [moved]])
})

test('each folder adopts a single-device reorder independently', () => {
  const base = backup(category(1, group(1, 1, 2, 3), group(2, 4, 5)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  permute(local, 3, 1, 2)
  groups(cloud)[1].siteList.reverse()
  for (const [a, b] of [[local, cloud], [cloud, local]]) {
    const result = mergeBackups(base, a, b)
    assert.deepEqual(groups(result).map(g => g.siteList.map(s => s.id)), [[3, 1, 2], [5, 4]])
  }
})

test('two reorders of one folder use cloud order and retain insertions at surviving neighbors', () => {
  const base = backup(category(1, group(1, 1, 2, 3, 4)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  permute(local, 2, 1, 3, 4, 6)
  permute(cloud, 1, 2, 4, 3, 7)
  assert.deepEqual(ids(mergeBackups(base, local, cloud)), [1, 2, 4, 6, 3, 7])
  assert.deepEqual(ids(mergeBackups(base, cloud, local)), [2, 1, 3, 7, 4, 6])
})

test('single-device reordering keeps leading, interior and trailing additions from its peer', () => {
  const base = backup(category(1, group(1, 1, 2, 3)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  permute(local, 3, 1, 2)
  permute(cloud, 4, 1, 5, 2, 3, 6)
  for (const [a, b] of [[local, cloud], [cloud, local]])
    assert.deepEqual(ids(mergeBackups(base, a, b)), [3, 6, 4, 1, 5, 2])
})

test('independent first edits preserve the starter rename and deletion alongside a new bookmark', () => {
  const base = { ...backup(), data: null }
  const added = backup(...copyBuiltInCatalog())
  const edited = backup(...copyBuiltInCatalog())
  const [unchanged, removed] = sites(edited)
  unchanged.name = 'My bookmark name'
  sites(edited).splice(1, 1)
  sites(added).push(site(-20))
  for (const [a, b] of [[added, edited], [edited, added]]) {
    const merged = mergeBackups(base, a, b)
    assert.equal(sites(merged).find(bookmark => bookmark.id === unchanged.id)?.name, 'My bookmark name')
    assert.equal(sites(merged).some(bookmark => bookmark.id === removed.id), false)
    assert.deepEqual(sites(merged).find(bookmark => bookmark.id === -20), site(-20))
  }
})

test('restoring defaults preserves an independent new bookmark from the other device', () => {
  const base = backup(...copyBuiltInCatalog())
  sites(base)[0].name = 'Old bookmark name'
  const restored = { ...backup(), data: null }
  const added = structuredClone(base)
  sites(added).push(site(-20))
  const expected = backup(...copyBuiltInCatalog())
  sites(expected).push(site(-20))
  for (const [a, b] of [[restored, added], [added, restored]])
    assert.deepEqual(mergeBackups(base, a, b), expected)
})

test('a fresh device adopts a populated account, preserving independent non-default settings', () => {
  const base = { ...backup(), data: null }
  const local = structuredClone(base)
  const cloud = backup(category(1, group(2, 3)))
  cloud.settings.iconStyle = 'Vivid'
  local.settings.theme = 'VastOcean'
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(result, { ...cloud, settings: { ...cloud.settings, theme: 'VastOcean' } })
})

test('matching edits and deletes on both devices are silent', () => {
  const base = backup(category(1, group(1, 1, 2)))
  const local = structuredClone(base)
  sites(local).pop()
  sites(local)[0].tags = ['shared']
  local.settings.theme = 'VastOcean'
  const result = mergeBackups(base, local, structuredClone(local))
  assert.deepEqual(result, local)
})

test('the normalized snapshot can be reused byte for byte on refresh and cloud-only edits', () => {
  const base = backup(category(1, group(2, 3)))
  const cloud = structuredClone(base)
  sites(cloud)[0].name = 'Only on Drive'
  assert.equal(JSON.stringify(mergeBackups(base, base, base)), JSON.stringify(base))
  assert.equal(JSON.stringify(mergeBackups(base, base, cloud)), JSON.stringify(cloud))
})

test('a deleted bookmark stays deleted when the other side edits a different one', () => {
  const base = backup(category(1, group(1, 1, 2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  sites(local).shift()
  sites(cloud)[1].tags = ['edited']
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(sites(result), [{ ...site(2), tags: ['edited'] }])
})

test('two full reorders of a 20,000-bookmark folder keep cloud order and both insertions', () => {
  const entryIds = Array.from({ length: 20_000 }, (_, index) => index)
  const base = backup(category(1, group(1, ...entryIds)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  sites(local).reverse()
  sites(local).push(site(20_000))
  const order = [...entryIds.filter(id => id % 2), ...entryIds.filter(id => id % 2 === 0), 20_001]
  permute(cloud, ...order)
  const expected = [...order]
  expected.splice(expected.indexOf(0) + 1, 0, 20_000)
  assert.deepEqual(ids(mergeBackups(base, local, cloud)), expected)
})

test('clearing an icon, background and tags on both devices agrees with omission on Drive', () => {
  const base = backup(category(1, group(1, 1, 2)))
  Object.assign(sites(base)[0], { tags: ['research'], bgColor: '#abc', favicon: 'https://site1.example/icon' })
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  Object.assign(sites(local)[0], { tags: [], bgColor: '', favicon: '' })
  sites(local)[1].name = 'Unrelated rename'
  groups(cloud)[0].siteList[0] = site(1)
  sites(cloud).push(site(3))
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(sites(result), [site(1), { ...site(2), name: 'Unrelated rename' }, site(3)])
})
