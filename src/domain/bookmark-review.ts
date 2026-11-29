import type { Category, Group, ModelSuggestion, Site } from '../types/site'
import { toModelBookmark } from './model-bookmark'
import { builtInDestinationIds, copySiteTree, createSiteIdAllocator } from './site-tree'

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

function importKey(site: Pick<Site, 'name' | 'url' | 'tags'>) {
  return JSON.stringify([site.name, site.url, [...site.tags ?? []].sort()])
}

function importFolderKey(group: Pick<Group, 'name' | 'enName'>) {
  return JSON.stringify([group.name, group.enName])
}

function folderContentsKey(name: string, sites: BookmarkFolder['sites']) {
  return JSON.stringify([name, sites.map(importKey).sort()])
}

function indexImportGroup(index: Map<string, Set<Group>>, key: string, group: Group) {
  const groups = index.get(key)
  if (groups)
    groups.add(group)
  else
    index.set(key, new Set([group]))
}

function takeImportGroup(groups: Set<Group> | undefined) {
  const group = groups?.values().next().value
  if (group)
    groups?.delete(group)
  return group
}

export function previewImport(base: Category[], folders: BookmarkFolder[], label: Label): BookmarkReview {
  const catalog = copySiteTree(base)
  const allocate = createSiteIdAllocator(catalog)
  const changes: ReviewRow[] = []
  const category = catalog.find(item => item.name === importedCategory.name && item.enName === importedCategory.enName)
    ?? { ...importedCategory, id: allocate(builtInDestinationIds.importedBookmarks), groupList: [] }
  if (!catalog.includes(category))
    catalog.push(category)

  const available = new Map<string, Set<Group>>()
  const byContents = new Map<string, Set<Group>>()
  for (const group of category.groupList) {
    const key = importFolderKey(group)
    indexImportGroup(available, key, group)
    indexImportGroup(byContents, folderContentsKey(key, group.siteList), group)
  }
  // Reserve exact matches before matching the remaining folders in order.
  const pending = folders.map((folder) => {
    const folderName: Pick<Group, 'name' | 'enName'> = folder.path.length ? { name: folder.path.join(' › ') } : unfiledGroup
    const key = importFolderKey(folderName)
    const matched = takeImportGroup(byContents.get(folderContentsKey(key, folder.sites)))
    if (matched)
      available.get(key)?.delete(matched)
    return { folder, folderName, key, matched }
  })
  for (const { folder, folderName, key, matched } of pending) {
    if (matched)
      continue
    let group = takeImportGroup(available.get(key))
    if (!group) {
      group = { id: allocate(folder.path.length ? undefined : builtInDestinationIds.unfiled), ...folderName, siteList: [] }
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

export function modelBookmarks(catalog: Category[], label: Label) {
  return entries(catalog).map(({ site }, id) => toModelBookmark({ id, title: label(site), url: site.url }))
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

export function previewOrganization(base: Category[], suggestions: ReadonlyMap<number, ModelSuggestion>, label: Label): BookmarkReview {
  const catalog = copySiteTree(base)
  const allocate = createSiteIdAllocator(catalog)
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
    if (suggestion.group === label(group))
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
