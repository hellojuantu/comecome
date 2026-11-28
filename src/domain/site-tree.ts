import type { Category, Group, Site } from '../types/site'

type NewRecord<T extends { id: number }> = Omit<T, 'id'> & { id?: number }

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
  Object.assign(categories[cateIndex].groupList[groupIndex].siteList[siteIndex], patch)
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

export function updateGroup(categories: Category[], cateIndex: number, groupIndex: number, group: Partial<Group>) {
  Object.assign(categories[cateIndex].groupList[groupIndex], group)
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
  Object.assign(categories[cateIndex], category)
}

export function deleteCategory(categories: Category[], cateIndex: number) {
  categories.splice(cateIndex, 1)
}
