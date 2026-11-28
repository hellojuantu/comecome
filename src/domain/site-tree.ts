import type { Category, Group, Site } from '../types/site'

export function ensureHttps(url: string | undefined) {
  if (url === undefined || url === null)
    return ''
  if (!url.match(/^(http:\/\/|https:\/\/).*/))
    return `https://${url}`
  return url
}

export function addSite(categories: Category[], cateIndex: number, groupIndex: number, site: Site) {
  site.url = ensureHttps(site?.url)
  categories[cateIndex].groupList[groupIndex].siteList.push(site)
}

export function updateSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number, site: Partial<Site>) {
  site.url = ensureHttps(site.url)
  Object.assign(categories[cateIndex].groupList[groupIndex].siteList[siteIndex], site)
}

export function deleteSite(categories: Category[], cateIndex: number, groupIndex: number, siteIndex: number) {
  categories[cateIndex].groupList[groupIndex].siteList.splice(siteIndex, 1)
}

export function addGroup(categories: Category[], cateIndex: number, group: Group) {
  categories[cateIndex].groupList.push(group)
}

export function updateGroup(categories: Category[], cateIndex: number, groupIndex: number, group: Partial<Group>) {
  Object.assign(categories[cateIndex].groupList[groupIndex], group)
}

export function deleteGroup(categories: Category[], cateIndex: number, groupIndex: number) {
  categories[cateIndex].groupList.splice(groupIndex, 1)
}

export function addCategory(categories: Category[], category: Category) {
  categories.push(category)
}

export function updateCategory(categories: Category[], cateIndex: number, category: Partial<Category>) {
  Object.assign(categories[cateIndex], category)
}

export function deleteCategory(categories: Category[], cateIndex: number) {
  categories.splice(cateIndex, 1)
}
