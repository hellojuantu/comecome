import type { Category, Group, Site } from '../types/site'

type NewRecord<T extends { id: number }> = Omit<T, 'id'> & { id?: number }
type BookmarkFieldError = 'url' | 'favicon'

// These destinations exist independently of which device first uses Quick Add or HTML import.
export const builtInDestinationIds = { quickSaves: -1, quickLinks: -2, importedBookmarks: -3, unfiled: -4 } as const

export function createSiteIdAllocator(categories: readonly Category[], children: { groupList?: Group[]; siteList?: Site[] } = {}) {
  const used = new Set<number>()
  const reserveSite = (site: Site) => used.add(site.id)
  function reserveGroup(group: Group) {
    used.add(group.id)
    group.siteList.forEach(reserveSite)
  }
  for (const category of categories) {
    used.add(category.id)
    category.groupList.forEach(reserveGroup)
  }
  children.groupList?.forEach(reserveGroup)
  children.siteList?.forEach(reserveSite)

  const words = new Uint32Array(2)
  return (preferred?: number) => {
    if (preferred !== undefined && !used.has(preferred)) {
      used.add(preferred)
      return preferred
    }
    let id: number
    do {
      crypto.getRandomValues(words)
      id = (words[0] & 0x1FFFFF) * 2 ** 32 + words[1]
    } while (used.has(id))
    used.add(id)
    return id
  }
}

export function copySiteTree(categories: Category[]): Category[] {
  return categories.map(category => ({
    ...category,
    groupList: category.groupList.map(group => ({
      ...group,
      siteList: group.siteList.map(site => site.tags ? { ...site, tags: [...site.tags] } : { ...site }),
    })),
  }))
}

function normalizeBookmarkUrl(value: string): string | undefined {
  const address = value.trim()
  const scheme = /^https?:\/\//i.exec(address)
  const destination = scheme ? address.slice(scheme[0].length) : address
  if (/^[\\/?#]|^\.{1,2}(?:[\\/?#]|$)/.test(destination))
    return undefined

  const hasSchemePrefix = /^[a-z][a-z\d+.-]*:/i.test(address)
  const hasHostAndPort = /^[^/:?#]+:\d+(?:[/?#]|$)/.test(address)
  if (!scheme && hasSchemePrefix && !hasHostAndPort)
    return undefined

  const url = scheme ? address : `https://${address}`
  return isWebUrl(url) ? url : undefined
}

export function addSite(categories: Category[], cateIndex: number, groupIndex: number, site: NewRecord<Site>): BookmarkFieldError | undefined {
  const url = normalizeBookmarkUrl(site.url)
  if (url === undefined)
    return 'url'
  if (!isBookmarkIcon(site.favicon))
    return 'favicon'

  categories[cateIndex].groupList[groupIndex].siteList.push({
    ...site,
    id: site.id ?? createSiteIdAllocator(categories)(),
    url,
  })
}

export function updateSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number, site: Partial<Site>): BookmarkFieldError | undefined {
  const existing = categories[cateIndex].groupList[groupIndex].siteList[siteIndex]
  const patch: Partial<Site> = { ...site }
  if (patch.url === undefined || patch.url === existing.url) {
    delete patch.url
  }
  else {
    const url = normalizeBookmarkUrl(patch.url)
    if (url === undefined)
      return 'url'
    patch.url = url
  }
  for (const field of ['favicon', 'bgColor'] as const) {
    if (patch[field] === '' && existing[field] === undefined)
      delete patch[field]
  }
  if (!isBookmarkIcon(patch.favicon))
    return 'favicon'

  updateLabel(existing, patch)
}

export function deleteSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number) {
  categories[cateIndex].groupList[groupIndex].siteList.splice(siteIndex, 1)
}

export function addGroup(categories: Category[], cateIndex: number, group: NewRecord<Group>) {
  categories[cateIndex].groupList.push({
    ...group,
    id: group.id ?? createSiteIdAllocator(categories, { siteList: group.siteList })(),
  })
}

function updateLabel<T extends { name: string; enName?: string }>(record: T, patch: Partial<T>) {
  const next = { ...patch }
  if (next.name !== undefined && next.name !== record.name) {
    if (next.name === record.enName)
      delete next.name
    else
      delete record.enName
  }
  Object.assign(record, next)
}

export function updateGroup(categories: Category[], cateIndex: number, groupIndex: number, group: Partial<Group>) {
  updateLabel(categories[cateIndex].groupList[groupIndex], group)
}

export function deleteGroup(categories: Category[], cateIndex: number, groupIndex: number) {
  categories[cateIndex].groupList.splice(groupIndex, 1)
}

export function addCategory(categories: Category[], category: NewRecord<Category>) {
  categories.push({
    ...category,
    id: category.id ?? createSiteIdAllocator(categories, { groupList: category.groupList })(),
  })
}

export function updateCategory(categories: Category[], cateIndex: number, category: Partial<Category>) {
  updateLabel(categories[cateIndex], category)
}

export function deleteCategory(categories: Category[], cateIndex: number) {
  categories.splice(cateIndex, 1)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNamedRecord(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && Number.isSafeInteger(value.id)
    && typeof value.name === 'string' && (value.enName === undefined || typeof value.enName === 'string')
}

export function isWebUrl(value: unknown, base?: string): boolean {
  if (typeof value !== 'string')
    return false
  try {
    return ['http:', 'https:'].includes(new URL(value, base).protocol)
  }
  catch {
    return false
  }
}

function isBookmarkIcon(value: unknown): boolean {
  return value === undefined || isWebUrl(value, 'https://c2tab.invalid/')
}

function isSite(value: unknown): value is Site {
  if (!isNamedRecord(value) || !isWebUrl(value.url))
    return false
  const { favicon, bgColor, tags } = value
  return isBookmarkIcon(favicon) && (bgColor === undefined || typeof bgColor === 'string')
    && (tags === undefined || (Array.isArray(tags) && tags.every(tag => typeof tag === 'string')))
}

function isGroup(value: unknown): value is Group {
  return isNamedRecord(value) && Array.isArray(value.siteList) && value.siteList.every(isSite)
}

function isCategory(value: unknown): value is Category {
  return isNamedRecord(value) && Array.isArray(value.groupList) && value.groupList.every(isGroup)
}

export function readSiteTree(value: unknown): Category[] | undefined {
  return (Array.isArray(value) && value.every(isCategory)) ? value : undefined
}
