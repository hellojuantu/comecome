import type { BuiltInCatalogSource } from '../types/setting'
import type { Category, Site } from '../types/site'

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

function presetSiteKey(site: Site) {
  return JSON.stringify([site.id, site.url, site.name])
}

export function restoreCatalogMetadata(saved: Category[], catalog: Category[]): Category[] {
  const groups = catalog.flatMap(category => category.groupList)
  const sites = new Map(groups.flatMap(group => group.siteList)
    .map(site => [presetSiteKey(site), site]))

  return saved.map((category) => {
    const original = catalog.find(item => item.id === category.id && item.name === category.name)
    return {
      ...category,
      enName: category.enName ?? original?.enName,
      groupList: category.groupList.map((group) => {
        const originalGroup = groups.find(item => item.id === group.id && item.name === group.name)
        return {
          ...group,
          enName: group.enName ?? originalGroup?.enName,
          siteList: group.siteList.map((site) => {
            const originalSite = sites.get(presetSiteKey(site))
            const region = site.region ?? originalSite?.region
            const enName = site.enName ?? originalSite?.enName
            return (region === site.region && enName === site.enName) ? site : { ...site, region, enName }
          }),
        }
      }),
    }
  })
}
