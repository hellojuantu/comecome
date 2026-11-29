import type { Settings } from '../types/setting'
import type { Category, Group, Site } from '../types/site'
import type { Backup } from './backup'
import { mergeOrder } from './sync-order.ts'

export type SyncConflictField = keyof Settings | Exclude<keyof Site, 'id'> | 'parent' | 'existence' | 'order'
export interface SyncConflict {
  key: string
  field: SyncConflictField
  label: string
  local: string | null
  cloud: string | null
}
export type SyncChoices = Readonly<Record<string, 'local' | 'cloud'>>

type Named = Pick<Category, 'id' | 'name' | 'enName'>
const folderFields = { name: true, enName: true } satisfies Record<Exclude<keyof Category | keyof Group, 'id' | 'groupList' | 'siteList'>, true>
const bookmarkFields = { ...folderFields, url: true, favicon: true, bgColor: true, tags: true } satisfies Record<Exclude<keyof Site, 'id'>, true>

type Entry = { parent: string } & (
  | { kind: 'category' | 'group'; item: Named }
  | { kind: 'bookmark'; item: Site }
)

const root = 'catalog'

function indexTree(backup: Backup) {
  const entries = new Map<string, Entry>()
  const children = new Map<string, string[]>()
  function add(entry: Entry) {
    const key = `${entry.kind}.${entry.item.id}`
    if (entries.has(key))
      throw new Error('Duplicate bookmark tree identity')
    entries.set(key, entry)
    const siblings = children.get(entry.parent)
    if (siblings)
      siblings.push(key)
    else
      children.set(entry.parent, [key])
    return key
  }
  for (const { groupList, ...category } of backup.data ?? []) {
    const categoryKey = add({ kind: 'category', item: category, parent: root })
    for (const { siteList, ...group } of groupList) {
      const groupKey = add({ kind: 'group', item: group, parent: categoryKey })
      for (const site of siteList)
        add({ kind: 'bookmark', item: site, parent: groupKey })
    }
  }
  return { entries, children }
}
type Tree = ReturnType<typeof indexTree>

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function comparable(field: string | undefined, value: unknown) {
  if ((field === 'favicon' || field === 'bgColor') && value === '')
    return undefined
  if (field === 'tags' && Array.isArray(value) && !value.length)
    return undefined
  return value
}

function equal(first: unknown, second: unknown, field?: string): boolean {
  const a = comparable(field, first)
  const b = comparable(field, second)
  if (a === b)
    return true
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((value, i) => equal(value, b[i]))
  if (isRecord(a) && isRecord(b)) {
    const fields = new Set([...Object.keys(a), ...Object.keys(b)])
    return [...fields].every(key => equal(a[key], b[key], key))
  }
  return false
}

// A deletion already includes descendant deletions. Only retained, added, moved or
// reordered content can require choosing between deleting and keeping the subtree.
function changedSubtrees(base: Tree, side: Tree) {
  const changed = new Set<string>()
  function mark(key: string) {
    while (key !== root && !changed.has(key)) {
      changed.add(key)
      key = side.entries.get(key)!.parent
    }
  }
  for (const [key, entry] of side.entries) {
    const old = base.entries.get(key)
    if (!old || old.parent !== entry.parent || !equal(entry.item, old.item))
      mark(key)
  }
  for (const [parent, children] of side.children) {
    const old = base.children.get(parent) ?? []
    const oldPositions = new Map(old.map((id, index) => [id, index]))
    let previous = -1
    for (const id of children) {
      const position = oldPositions.get(id)
      if (position !== undefined) {
        if (position < previous) {
          mark(parent)
          break
        }
        previous = position
      }
    }
  }
  return changed
}

function mapFields<T extends object>(record: T, read: <K extends keyof T>(key: K) => T[K]) {
  const result = { ...record }
  for (const key in result)
    result[key] = read(key)
  return result
}

function describeValue(value: unknown) {
  if (value === undefined)
    return null
  return Array.isArray(value) ? value.join(', ') : String(value)
}

function location(tree: Tree, key: string): string {
  const entry = tree.entries.get(key)
  if (!entry)
    return ''
  const siblings = tree.children.get(entry.parent) ?? []
  const name = siblings.some(id => id !== key && tree.entries.get(id)?.item.name === entry.item.name)
    ? `${entry.item.name} (#${entry.item.id})`
    : entry.item.name
  const parent = location(tree, entry.parent)
  return parent ? `${parent} / ${name}` : name
}

function describeEntry(tree: Tree, key: string) {
  const entry = tree.entries.get(key)
  if (!entry)
    return null
  const path = location(tree, key)
  return entry.kind === 'bookmark' ? `${path} · ${entry.item.url}` : path
}

function describeSubtree(tree: Tree, key: string, changed: (id: string) => boolean) {
  const name = describeEntry(tree, key)
  const details: string[] = []
  let total = 0
  function visit(id: string) {
    for (const child of tree.children.get(id) ?? []) {
      if (!changed(child))
        continue
      const entry = tree.entries.get(child)!
      if (entry.kind === 'bookmark' || !tree.children.get(child)?.length) {
        total++
        if (details.length < 3)
          details.push(entry.kind === 'bookmark' ? `${entry.item.name} · ${entry.item.url}` : entry.item.name)
      }
      else {
        visit(child)
      }
    }
  }
  visit(key)
  if (!total)
    return name
  if (total > details.length)
    details.push(`+${total - details.length}`)
  return `${name}\n${details.join('\n')}`
}

function mergeAgainst(bases: readonly Backup[], local: Backup, cloud: Backup, choices: SyncChoices) {
  const conflicts: SyncConflict[] = []
  function choose<T>(key: string, field: SyncConflictField, label: string, left: T, right: T, describeLeft = describeValue(left), describeRight = describeValue(right)) {
    const side = choices[key]
    if (!side)
      conflicts.push({ key, field, label, local: describeLeft, cloud: describeRight })
    return side === 'cloud' ? right : left
  }
  function fieldValue<T>(key: string, field: SyncConflictField, label: () => string, initial: readonly (T | undefined)[], left: T, right: T, display?: (side: 'local' | 'cloud') => string | null) {
    if (equal(left, right, field))
      return right
    if (initial.every(value => equal(right, value, field)))
      return left
    if (initial.every(value => equal(left, value, field)))
      return right
    return choose(`${key}.${field}`, field, label(), left, right, display?.('local'), display?.('cloud'))
  }
  function preference<K extends keyof Settings>(key: K) {
    return fieldValue('settings', key, () => '', bases.map(base => base.settings[key]), local.settings[key], cloud.settings[key])
  }
  const settings = mapFields(local.settings, preference)

  if (equal(local.data, cloud.data) || bases.every(base => equal(base.data, local.data)))
    return { backup: { ...cloud, settings }, conflicts }
  if (bases.every(base => equal(base.data, cloud.data)))
    return { backup: { ...local, settings }, conflicts }

  const left = indexTree(local)
  const right = indexTree(cloud)
  const histories = bases.map((backup) => {
    const tree = indexTree(backup)
    return { tree, local: changedSubtrees(tree, left), cloud: changedSubtrees(tree, right) }
  })
  const entries = new Map<string, Entry>()
  const keepSubtree = new Map<string, boolean>()
  const keys = [...new Set([...left.entries.keys(), ...right.entries.keys()])].sort()

  function mergeEntry(key: string): Entry | undefined {
    const originals = histories.map(history => history.tree.entries.get(key))
    const l = left.entries.get(key)
    const r = right.entries.get(key)
    if (!l || !r) {
      const survivor = l ?? r
      if (!survivor)
        return
      const inherited = keepSubtree.get(survivor.parent)
      const side = l ? 'local' : 'cloud'
      const added = originals.every(entry => !entry)
      const removed = histories.every(history => history.tree.entries.has(key) && !history[side].has(key))
      let keep = inherited ?? added
      if (inherited === undefined && !added && !removed) {
        const changed = (id: string) => histories.some(history => history[side].has(id))
        keep = choose(`${key}.existence`, 'existence', location(histories[0].tree, key) || location(l ? left : right, key), !!l, !!r,
          describeSubtree(left, key, changed), describeSubtree(right, key, changed))
      }
      if (!added || inherited !== undefined)
        keepSubtree.set(key, keep)
      return keep ? survivor : undefined
    }
    const label = () => location(histories[0].tree, key) || location(left, key)
    const parent = fieldValue(key, 'parent', label, originals.map(entry => entry?.parent), l.parent, r.parent,
      side => side === 'local' ? location(left, l.parent) : location(right, r.parent))
    function mergeFields<T extends Named, K extends keyof T & SyncConflictField>(old: (T | undefined)[], a: T, c: T, fields: Record<K, true>) {
      const merged = { ...a }
      for (const field in fields) {
        const value = fieldValue(key, field, label, old.map(item => item?.[field]), a[field], c[field])
        if (value === undefined)
          delete merged[field]
        else
          merged[field] = value
      }
      return merged
    }
    if (l.kind === 'bookmark' && r.kind === 'bookmark') {
      const old = originals.map(entry => entry?.kind === 'bookmark' ? entry.item : undefined)
      return { kind: 'bookmark', parent, item: mergeFields(old, l.item, r.item, bookmarkFields) }
    }
    const item = mergeFields(originals.map(entry => entry?.item), l.item, r.item, folderFields)
    return { kind: r.kind === 'category' ? 'category' : 'group', item, parent }
  }

  // Parents decide delete-versus-edit once for their entire missing subtree.
  for (const kind of ['category', 'group', 'bookmark']) {
    for (const key of keys) {
      if (!key.startsWith(`${kind}.`))
        continue
      const entry = mergeEntry(key)
      if (!entry)
        continue
      if (entry.parent === root || entries.has(entry.parent)) {
        entries.set(key, entry)
      }
      else {
        // A move into a deleted folder can keep its original, surviving location.
        const alternate = [left.entries.get(key), right.entries.get(key)].find(other => other && entries.has(other.parent))
        if (alternate)
          entries.set(key, { ...entry, parent: alternate.parent })
      }
    }
  }

  function ordered(parent: string) {
    const children = (tree: Tree) => (tree.children.get(parent) ?? []).filter(id => entries.get(id)?.parent === parent)
    const describe = (ids: string[], tree: Tree, other: Tree) => ids.map(id => describeEntry(tree.entries.has(id) ? tree : other, id)).join(' → ')
    return mergeOrder(histories.map(history => children(history.tree)), children(left), children(right), (l, r) => {
      const key = `order.${parent}.${[...l].sort().join(',')}`
      return choose(key, 'order', location(left, parent) || location(right, parent), l, r, describe(l, left, right), describe(r, right, left))
    })
  }
  const data: Category[] = ordered(root).map((category) => {
    const groupList: Group[] = ordered(category).map((group) => {
      const siteList = ordered(group).flatMap((key) => {
        const entry = entries.get(key)!
        return entry.kind === 'bookmark' ? [entry.item] : []
      })
      return { ...entries.get(group)!.item, siteList }
    })
    return { ...entries.get(category)!.item, groupList }
  })
  let catalog: Category[] | null = data
  if (!data.length && (local.data === null || cloud.data === null)) {
    // If the final entry was removed, its delete choice already settled the catalog.
    const emptyOnBoth = !local.data?.length && !cloud.data?.length
    const keepEmpty = emptyOnBoth && fieldValue(root, 'existence', () => '', bases.map(base => base.data !== null),
      local.data !== null, cloud.data !== null, side => (side === 'local' ? local : cloud).data === null ? null : '[]')
    if (!keepEmpty)
      catalog = null
  }
  const backup: Backup = { version: 2, data: catalog, settings }
  return { backup, conflicts }
}

export function mergeBackups(base: Backup, local: Backup, cloud: Backup, choices: SyncChoices = {}) {
  return mergeAgainst([base], local, cloud, choices)
}

// A hand-edited cloud file may no longer identify the last writer. An automatic
// result is safe only where both possible upload histories give the same answer.
export function mergeUncertainUpload(base: Backup, submittedLocal: Backup, local: Backup, cloud: Backup, choices: SyncChoices = {}) {
  return mergeAgainst([base, submittedLocal], local, cloud, choices)
}
