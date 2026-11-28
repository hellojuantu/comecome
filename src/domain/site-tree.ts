import type { Category, Group, Site } from '../types/site'

type NewRecord<T extends { id: number }> = Omit<T, 'id'> & { id?: number }

export function copySiteTree(categories: Category[]): Category[] {
  return categories.map(category => ({
    ...category,
    groupList: category.groupList.map(group => ({
      ...group,
      siteList: group.siteList.map(site => ({ ...site })),
    })),
  }))
}

export function ensureHttps(url: string | undefined) {
  if (url === undefined || url === null)
    return ''
  if (!url.match(/^(http:\/\/|https:\/\/).*/))
    return `https://${url}`
  return url
}

export function addSite(categories: Category[], cateIndex: number, groupIndex: number, site: NewRecord<Site>) {
  categories[cateIndex].groupList[groupIndex].siteList.push({
    ...site,
    id: site.id ?? Date.now(),
    url: ensureHttps(site.url),
  })
}

export function updateSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number, site: Partial<Site>) {
  const patch: Partial<Site> = { ...site }
  if (patch.url === undefined)
    delete patch.url
  else
    patch.url = ensureHttps(patch.url)
  const current = categories[cateIndex].groupList[groupIndex].siteList[siteIndex]
  const renamed = patch.name !== undefined && patch.name !== current.name && patch.name !== current.enName
  if (renamed || (patch.url !== undefined && patch.url !== current.url))
    delete current.region
  updateLabel(current, patch)
}

export function deleteSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number) {
  categories[cateIndex].groupList[groupIndex].siteList.splice(siteIndex, 1)
}

export function addGroup(categories: Category[], cateIndex: number, group: NewRecord<Group>) {
  categories[cateIndex].groupList.push({
    ...group,
    id: group.id ?? Date.now(),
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
    id: category.id ?? Date.now(),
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

function isWebUrl(value: unknown, base?: string): boolean {
  if (typeof value !== 'string')
    return false
  try {
    return ['http:', 'https:'].includes(new URL(value, base).protocol)
  }
  catch {
    return false
  }
}

function isSite(value: unknown): value is Site {
  if (!isNamedRecord(value) || !isWebUrl(value.url))
    return false
  const { favicon, bgColor, region } = value
  const validIcon = favicon === undefined || favicon === '' || isWebUrl(favicon, 'https://comecome.invalid/')
  return validIcon && (bgColor === undefined || typeof bgColor === 'string')
    && (region === undefined || region === 'mainland' || region === 'global')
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
