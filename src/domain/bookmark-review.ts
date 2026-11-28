import type { Category, Group, Site } from '../types/site'
import { copySiteTree } from './site-tree'

export interface ReviewRow {
  kind: 'add' | 'folder' | 'duplicate' | 'move' | 'rename' | 'tag'
  title: string
  detail: string
  url?: string
}

export interface BookmarkReview {
  catalog: Category[]
  changes: ReviewRow[]
}

export interface BookmarkFolder {
  path: string[]
  sites: Omit<Site, 'id'>[]
}

type Label = (item: { name: string; enName?: string }) => string

const importedCategory = { name: '导入的书签', enName: 'Imported bookmarks' }
const unfiledGroup = { name: '未归档', enName: 'Unfiled' }

function allocateIds(catalog: Category[]) {
  const used = new Set<number>()
  for (const category of catalog) {
    used.add(category.id)
    for (const group of category.groupList) {
      used.add(group.id)
      for (const site of group.siteList)
        used.add(site.id)
    }
  }
  let next = 1
  return () => {
    while (used.has(next))
      next++
    return next++
  }
}

function importKey(site: Pick<Site, 'name' | 'url' | 'tags'>) {
  return JSON.stringify([site.name, site.url, [...site.tags ?? []].sort()])
}

export function previewImport(base: Category[], folders: BookmarkFolder[], label: Label): BookmarkReview {
  const catalog = copySiteTree(base)
  const allocate = allocateIds(catalog)
  const changes: ReviewRow[] = []
  const category = catalog.find(item => item.name === importedCategory.name && item.enName === importedCategory.enName)
    ?? { ...importedCategory, id: allocate(), groupList: [] }
  if (!catalog.includes(category))
    catalog.push(category)

  // Match repeated folder names by occurrence. A second import adds only new entries.
  const available = new Map<string, Group[]>()
  for (const group of category.groupList) {
    const key = JSON.stringify([group.name, group.enName])
    const list = available.get(key) ?? []
    list.push(group)
    available.set(key, list)
  }
  for (const folder of folders) {
    const folderName: Pick<Group, 'name' | 'enName'> = folder.path.length ? { name: folder.path.join(' › ') } : unfiledGroup
    let group = available.get(JSON.stringify([folderName.name, folderName.enName]))?.shift()
    if (!group) {
      group = { id: allocate(), ...folderName, siteList: [] }
      category.groupList.push(group)
      changes.push({ kind: 'folder', title: label(group), detail: label(category) })
    }
    const counts = new Map<string, number>()
    for (const site of group.siteList) {
      const key = importKey(site)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    for (const site of folder.sites) {
      const key = importKey(site)
      const existing = counts.get(key) ?? 0
      if (existing > 0) {
        counts.set(key, existing - 1)
        continue
      }
      group.siteList.push({ ...site, id: allocate() })
      changes.push({ kind: 'add', title: site.name, detail: label(group), url: site.url })
    }
  }
  return { catalog, changes }
}

function entries(catalog: Category[]) {
  return catalog.flatMap(category => category.groupList.flatMap(group => group.siteList.map(site => ({ category, group, site }))))
}

interface Suggestion { group?: string; title?: string; tags?: string[] }

function modelAddress(url: string) {
  const { origin, pathname } = new URL(url)
  return origin + pathname
}

export function modelBookmarks(catalog: Category[], label: Label) {
  return entries(catalog).map(({ site }, id) => {
    const url = modelAddress(site.url)
    // Browsers sometimes save the page URL as the bookmark title, too.
    const title = label(site).replaceAll(site.url, url)
    return { id, title, url }
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= limit
}

export function readModelSuggestions(raw: unknown, ids: number[]): Map<number, Suggestion> {
  const expected = new Set(ids)
  const suggestions = new Map<number, Suggestion>()
  if (!isRecord(raw) || !Array.isArray(raw.groups) || raw.groups.length > ids.length)
    throw new Error('Invalid groups')
  for (const group of raw.groups) {
    if (!isRecord(group) || !validText(group.name, 512) || !Array.isArray(group.bookmarkIds) || !group.bookmarkIds.length)
      throw new Error('Invalid group')
    for (const id of group.bookmarkIds) {
      if (typeof id !== 'number' || !expected.has(id) || suggestions.has(id))
        throw new Error('Unknown or repeated bookmark')
      suggestions.set(id, { group: group.name.trim() })
    }
  }
  if (suggestions.size !== expected.size)
    throw new Error('Missing bookmarks')
  for (const field of ['titles', 'tags'] as const) {
    if (raw[field] === undefined)
      continue
    const data = raw[field]
    if (!isRecord(data))
      throw new Error('Invalid suggestions')
    for (const [key, value] of Object.entries(data)) {
      const suggestion = suggestions.get(Number(key))
      if (!suggestion || String(Number(key)) !== key)
        throw new Error('Invalid bookmark')
      if (field === 'titles' && validText(value, 512))
        suggestion.title = value.trim()
      else if (field === 'tags' && Array.isArray(value) && value.length <= 32 && value.every(tag => validText(tag, 128)))
        suggestion.tags = value.map(tag => tag.trim())
      else
        throw new Error('Invalid bookmark metadata')
    }
  }
  return suggestions
}

export function previewDuplicates(base: Category[], label: Label): BookmarkReview {
  const catalog = copySiteTree(base)
  const changes: ReviewRow[] = []
  for (const category of catalog) {
    for (const group of category.groupList) {
      const seen = new Set<string>()
      group.siteList = group.siteList.filter((site) => {
        const key = JSON.stringify([importKey(site), site.enName, site.bgColor, site.favicon])
        if (seen.has(key)) {
          changes.push({ kind: 'duplicate', title: label(site), detail: label(group), url: site.url })
          return false
        }
        seen.add(key)
        return true
      })
    }
  }
  return { catalog, changes }
}

export function previewOrganization(base: Category[], suggestions: Map<number, Suggestion>, label: Label): BookmarkReview {
  const catalog = copySiteTree(base)
  const allocate = allocateIds(catalog)
  const changes: ReviewRow[] = []
  const rows = entries(catalog)
  const moving = new Set<Site>()
  const arrivals: { target: Group; site: Site }[] = []
  rows.forEach(({ category, group, site }, id) => {
    const suggestion = suggestions.get(id)
    if (!suggestion)
      return
    const title = label(site)
    if (suggestion.title && suggestion.title !== title) {
      changes.push({ kind: 'rename', title, detail: suggestion.title, url: site.url })
      if (site.enName && title === site.enName)
        site.enName = suggestion.title
      else
        site.name = suggestion.title
    }
    const addedTags = [...new Set(suggestion.tags)].filter(tag => !site.tags?.includes(tag))
    if (addedTags.length) {
      changes.push({ kind: 'tag', title, detail: addedTags.join(', '), url: site.url })
      site.tags = [...site.tags ?? [], ...addedTags]
    }
    if (!suggestion.group || suggestion.group === label(group))
      return
    let target = category.groupList.find(item => label(item) === suggestion.group)
    if (!target) {
      target = { id: allocate(), name: suggestion.group, siteList: [] }
      category.groupList.push(target)
    }
    changes.push({ kind: 'move', title, detail: `${label(group)} → ${suggestion.group}`, url: site.url })
    moving.add(site)
    arrivals.push({ target, site })
  })
  for (const category of catalog) {
    for (const group of category.groupList)
      group.siteList = group.siteList.filter(site => !moving.has(site))
  }
  for (const { target, site } of arrivals)
    target.siteList.push(site)
  return { catalog, changes }
}
