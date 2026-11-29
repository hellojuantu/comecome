import assert from 'node:assert/strict'
import { test } from 'node:test'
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
  assert.deepEqual(merged.conflicts, [])
  assert.equal(merged.backup.settings.theme, 'VastOcean')
  assert.equal(merged.backup.settings.locale, 'en')
  assert.deepEqual(groups(merged.backup)[1].siteList, [{ ...site(1), name: 'Renamed' }])
  assert.deepEqual(ids(merged.backup), [2, 3, 4])
  assert.deepEqual(mergeBackups(base, cloud, local).backup, merged.backup)
})

test('only an incompatible value gets a choice and each choice preserves other edits', () => {
  const base = backup(category(1, group(1, 1)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  local.settings.theme = 'VastOcean'
  cloud.settings.theme = 'EarlySpring'
  local.settings.locale = 'en'
  sites(local)[0].name = 'First'
  sites(cloud)[0].name = 'Second'
  sites(cloud)[0].tags = ['science']
  const preview = mergeBackups(base, local, cloud)
  assert.deepEqual(preview.conflicts.map(c => [c.field, c.local, c.cloud]), [
    ['theme', 'VastOcean', 'EarlySpring'], ['name', 'First', 'Second'],
  ])
  const chosen = mergeBackups(base, local, cloud, {
    [preview.conflicts[0].key]: 'cloud', [preview.conflicts[1].key]: 'local',
  })
  assert.deepEqual(chosen.conflicts, [])
  assert.equal(chosen.backup.settings.locale, 'en')
  assert.equal(chosen.backup.settings.theme, 'EarlySpring')
  assert.deepEqual(sites(chosen.backup), [{ ...site(1), name: 'First', tags: ['science'] }])
})

test('deleting a folder versus editing its child is a single choice and a moved-out child survives either way', () => {
  const base = backup(category(1, group(1, 1, 2), group(2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  const [removed] = groups(local).splice(0, 1)
  groups(local)[0].siteList.push(removed.siteList[1])
  sites(cloud)[0].name = 'Edited inside folder'
  sites(cloud)[1].url = 'https://moved.example/'
  const { conflicts } = mergeBackups(base, local, cloud)
  assert.deepEqual(conflicts.map(c => [c.key, c.local]), [['group.1.existence', null]])
  for (const side of ['local', 'cloud']) {
    const result = mergeBackups(base, local, cloud, { [conflicts[0].key]: side })
    assert.deepEqual(result.conflicts, [])
    const list = groups(result.backup)
    assert.deepEqual(list.map(g => g.id), side === 'local' ? [2] : [1, 2])
    assert.deepEqual(list.at(-1).siteList, [{ ...site(2), url: 'https://moved.example/' }])
    if (side === 'cloud')
      assert.equal(sites(result.backup)[0].name, 'Edited inside folder')
  }
})

test('delete versus a move to a newly created group is still an item conflict', () => {
  const base = backup(category(1, group(1, 1)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  sites(local).pop()
  sites(cloud).pop()
  groups(cloud).push(group(2, 1))
  const { conflicts } = mergeBackups(base, local, cloud)
  assert.deepEqual(conflicts.map(c => c.key), ['bookmark.1.existence'])
  assert.deepEqual(groups(mergeBackups(base, local, cloud, { [conflicts[0].key]: 'cloud' }).backup)[1].siteList, [site(1)])
})

test('selecting deletion of a folder retains outside items which the other device moved in', () => {
  const base = backup(category(1, group(1), group(2, 1)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  groups(local).shift()
  sites(local)[0].tags = ['keep']
  sites(cloud).push(groups(cloud)[1].siteList.pop())
  const result = mergeBackups(base, local, cloud, { 'group.1.existence': 'local' })
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(sites(result.backup), [{ ...site(1), tags: ['keep'] }])
})

test('deleting some children on one device is compatible with deleting their parent on the other', () => {
  const base = backup(category(1, group(1, 1, 2), group(2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  groups(local).shift()
  sites(cloud).pop()
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.backup, local)
})

test('incompatible moves ask for a destination and preserve bookmark edits', () => {
  const base = backup(category(1, group(1, 1), group(2), group(3)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  const moved = sites(local).pop()
  moved.name = 'On the move'
  groups(local)[1].siteList.push(moved)
  groups(cloud)[2].siteList.push(sites(cloud).pop())
  const { conflicts } = mergeBackups(base, local, cloud)
  assert.deepEqual(conflicts.map(c => [c.field, c.local, c.cloud]), [['parent', 'Category 1 / Group 2', 'Category 1 / Group 3']])
  const result = mergeBackups(base, local, cloud, { [conflicts[0].key]: 'cloud' })
  assert.deepEqual(groups(result.backup).map(g => g.siteList), [[], [], [moved]])
})

test('disjoint reorderings combine in both directions', () => {
  const base = backup(category(1, group(1, 1, 2, 3, 4)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  permute(local, 2, 1, 3, 4)
  permute(cloud, 1, 2, 4, 3)
  for (const [a, b] of [[local, cloud], [cloud, local]]) {
    const result = mergeBackups(base, a, b)
    assert.deepEqual(result.conflicts, [])
    assert.deepEqual(ids(result.backup), [2, 1, 4, 3])
  }
})

test('resolving an ordering cycle keeps unrelated reorders and insertions', () => {
  const base = backup(category(1, group(1, 1, 2, 3, 4, 5)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  permute(local, 2, 1, 3, 5, 4, 6)
  permute(cloud, 1, 3, 2, 4, 5, 7)
  const { conflicts } = mergeBackups(base, local, cloud)
  assert.deepEqual(conflicts.map(c => c.field), ['order'])
  for (const side of ['local', 'cloud']) {
    const result = mergeBackups(base, local, cloud, { [conflicts[0].key]: side })
    assert.deepEqual(result.conflicts, [])
    const order = ids(result.backup)
    assert.deepEqual(order.slice(0, 5), side === 'local' ? [2, 1, 3, 5, 4] : [1, 3, 2, 5, 4])
    assert.deepEqual(new Set(order.slice(5)), new Set([6, 7]))
  }
})

test('a fresh device adopts a populated account, preserving independent non-default settings', () => {
  const base = { ...backup(), data: null }
  const local = structuredClone(base)
  const cloud = backup(category(1, group(2, 3)))
  cloud.settings.catalogSource = 'custom'
  local.settings.theme = 'VastOcean'
  const { backup: result, conflicts } = mergeBackups(base, local, cloud)
  assert.deepEqual(conflicts, [])
  assert.deepEqual(result, { ...cloud, settings: { ...cloud.settings, theme: 'VastOcean' } })
})

test('matching edits and deletes on both devices are silent', () => {
  const base = backup(category(1, group(1, 1, 2)))
  const local = structuredClone(base)
  sites(local).pop()
  sites(local)[0].tags = ['shared']
  local.settings.theme = 'VastOcean'
  const result = mergeBackups(base, local, structuredClone(local))
  assert.deepEqual(result, { backup: local, conflicts: [] })
})

test('the normalized snapshot can be reused byte for byte on refresh and cloud-only edits', () => {
  const base = backup(category(1, group(2, 3)))
  const cloud = structuredClone(base)
  sites(cloud)[0].name = 'Only on Drive'
  assert.equal(JSON.stringify(mergeBackups(base, base, base).backup), JSON.stringify(base))
  assert.equal(JSON.stringify(mergeBackups(base, base, cloud).backup), JSON.stringify(cloud))
})

test('a deleted bookmark stays deleted when the other side edits a different one', () => {
  const base = backup(category(1, group(1, 1, 2)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  sites(local).shift()
  sites(cloud)[1].tags = ['edited']
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(sites(result.backup), [{ ...site(2), tags: ['edited'] }])
})

test('merging moves across a 20,000-bookmark folder preserves untouched runs and independent edits', () => {
  const entryIds = Array.from({ length: 20_000 }, (_, index) => index)
  const base = backup(category(1, group(1, ...entryIds)))
  const local = structuredClone(base)
  const cloud = structuredClone(base)
  const l = sites(local)
  const c = sites(cloud)
  l.push(l.shift())
  ;[c[9999], c[10000]] = [c[10000], c[9999]]
  const result = mergeBackups(base, local, cloud)
  assert.deepEqual(result.conflicts, [])
  const expected = c.map(s => s.id)
  expected.push(expected.shift())
  assert.deepEqual(ids(result.backup), expected)
})
