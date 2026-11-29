import type { Category, Group, Site } from '../types/site'
import type { Backup } from './backup'
import { copyBuiltInCatalog } from './preset.ts'
import { mergeOrder } from './sync-order.ts'

type Named = Pick<Category, 'id' | 'name' | 'enName'>
const folderFields = { name: true, enName: true } satisfies Record<Exclude<keyof Category | keyof Group, 'id' | 'groupList' | 'siteList'>, true>
const bookmarkFields = { ...folderFields, url: true, favicon: true, bgColor: true, tags: true } satisfies Record<Exclude<keyof Site, 'id'>, true>

type Entry = { parent: string } & (
  | { kind: 'category' | 'group'; item: Named }
  | { kind: 'bookmark'; item: Site }
)

const root = 'catalog'

function indexTree(catalog: Category[]) {
  const entries = new Map<string, Entry>()
  const children = new Map<string, string[]>()
  function add(entry: Entry) {
    const key = `${entry.kind}.${entry.item.id}`
    entries.set(key, entry)
    const siblings = children.get(entry.parent)
    if (siblings)
      siblings.push(key)
    else
      children.set(entry.parent, [key])
    return key
  }
  for (const { groupList, ...category } of catalog) {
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

// A saved cloud change wins when both devices edit the same field.
function mergeValue<T>(base: T | undefined, local: T, cloud: T, field?: string): T {
  if (equal(cloud, local, field) || !equal(cloud, base, field))
    return cloud
  return local
}

function mergeFields<T extends object, K extends keyof T & string>(
  base: T | undefined, local: T, cloud: T, fields: Record<K, unknown>,
): T {
  const merged = { ...cloud }
  for (const field in fields) {
    const value = mergeValue(base?.[field], local[field], cloud[field], field)
    if (value === undefined)
      delete merged[field]
    else
      merged[field] = value
  }
  return merged
}

// A delete applies independently to each node. An edit keeps that node and its ancestors.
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
  // An inversion changes both siblings' relative position. Inserting or deleting
  // their neighbors alone leaves those siblings unchanged.
  for (const [parent, children] of side.children) {
    const old = base.children.get(parent) ?? []
    const oldPositions = new Map(old.map((id, index) => [id, index]))
    let highest = -1
    let lowest = old.length
    for (let i = 0; i < children.length; i++) {
      const first = children[i]
      const last = children[children.length - 1 - i]
      const earlier = oldPositions.get(first)
      const later = oldPositions.get(last)
      if (earlier !== undefined) {
        if (earlier < highest)
          mark(first)
        highest = Math.max(highest, earlier)
      }
      if (later !== undefined) {
        if (later > lowest)
          mark(last)
        lowest = Math.min(lowest, later)
      }
    }
  }
  return changed
}

export function mergeBackups(base: Backup, local: Backup, cloud: Backup): Backup {
  const settings = mergeFields(base.settings, local.settings, cloud.settings, cloud.settings)
  if (equal(local.data, cloud.data) || equal(base.data, local.data))
    return { ...cloud, settings }
  if (equal(base.data, cloud.data))
    return { ...local, settings }

  const builtIn = copyBuiltInCatalog()
  const original = indexTree(base.data ?? builtIn)
  const left = indexTree(local.data ?? builtIn)
  const right = indexTree(cloud.data ?? builtIn)
  const localChanges = changedSubtrees(original, left)
  const cloudChanges = changedSubtrees(original, right)
  const entries = new Map<string, Entry>()
  for (const key of new Set([...left.entries.keys(), ...right.entries.keys()])) {
    const l = left.entries.get(key)
    const r = right.entries.get(key)
    if (!l || !r) {
      if (l && localChanges.has(key))
        entries.set(key, l)
      if (r && cloudChanges.has(key))
        entries.set(key, r)
      continue
    }
    const old = original.entries.get(key)
    const parent = mergeValue(old?.parent, l.parent, r.parent)
    if (l.kind === 'bookmark' && r.kind === 'bookmark') {
      const previous = old?.kind === 'bookmark' ? old.item : undefined
      entries.set(key, { kind: 'bookmark', parent, item: mergeFields(previous, l.item, r.item, bookmarkFields) })
    }
    else {
      entries.set(key, { kind: l.kind === 'category' ? 'category' : 'group', parent, item: mergeFields(old?.item, l.item, r.item, folderFields) })
    }
  }
  function ordered(parent: string) {
    const children = (tree: Tree) => (tree.children.get(parent) ?? []).filter(id => entries.get(id)?.parent === parent)
    return mergeOrder(children(original), children(left), children(right))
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
  const hasCatalog = mergeValue(base.data !== null, local.data !== null, cloud.data !== null)
  return { version: 2, data: (!hasCatalog && equal(data, builtIn)) ? null : data, settings }
}
