import type { BuiltInCatalogSource } from '../types/setting'
import type { Category } from '../types/site'

export const SITES_PER_GROUP = 6

export function filterCatalog(data: Category[], source: BuiltInCatalogSource): Category[] {
  return data.map(category => ({
    ...category,
    groupList: category.groupList.map(group => ({
      ...group,
      siteList: group.siteList.filter(site => !site.region || site.region === source),
    })).filter(group => group.siteList.length > 0),
  }))
}
