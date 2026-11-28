import type { Category, Group, Site } from '../types/site'

import type { CatalogSource } from '../types/setting'

export const SITES_PER_GROUP = 6

export function isSiteInCatalogSource(site: Site, source: CatalogSource) {
  return source === 'all' || !site.region || site.region === source
}

export function filterCatalog(data: Category[], source: CatalogSource): Category[] {
  if (source === 'all')
    return data

  return data.map(category => ({
    ...category,
    groupList: category.groupList.map(group => ({
      ...group,
      siteList: group.siteList.filter(site => isSiteInCatalogSource(site, source)),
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

  return saved.map(category => {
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
            return region === site.region && enName === site.enName ? site : { ...site, region, enName }
          }),
        }
      }),
    }
  })
}

function urlKey(value: string) {
  try {
    const url = new URL(value)
    return url.host.replace(/^www\./, '') + url.pathname.replace(/\/$/, '') + url.search + url.hash
  }
  catch {
    return value
  }
}

function sameLabel(left: Category | Group, right: Category | Group) {
  return left.name === right.name || left.name === right.enName || left.enName === right.name
}

function availableId(records: { id: number }[], proposed: number) {
  const used = new Set(records.map(record => record.id))
  let id = proposed
  while (used.has(id))
    id += 1
  return id
}

function findCatalogRow(groups: Group[], group: Group, ordinal: number): Group {
  const label = ordinal === 1 ? group : {
    ...group,
    name: `${group.name} ${ordinal}`,
    enName: group.enName && `${group.enName} ${ordinal}`,
  }
  const existing = groups.find(item => sameLabel(item, label))
  if (existing)
    return existing

  const row = { ...label, id: availableId(groups, group.id), siteList: [] }
  groups.push(row)
  return row
}

function hasSpace(group: Group, site: Site) {
  const sources: CatalogSource[] = site.region ? [site.region] : ['global', 'mainland']
  return sources.every(source =>
    group.siteList.filter(existing => isSiteInCatalogSource(existing, source)).length < SITES_PER_GROUP)
}

export function mergeCatalog(current: Category[], catalog: Category[], source: CatalogSource) {
  const data = current.map(category => ({
    ...category,
    groupList: category.groupList.map(group => ({ ...group, siteList: [...group.siteList] })),
  }))
  const seen = new Set(data.flatMap(category => category.groupList.flatMap(group => group.siteList.map(site => urlKey(site.url)))))
  let added = 0

  for (const category of catalog) {
    for (const group of category.groupList) {
      const additions = group.siteList.filter((site) => {
        if (!isSiteInCatalogSource(site, source))
          return false

        const key = urlKey(site.url)
        if (seen.has(key))
          return false

        seen.add(key)
        return true
      })
      if (!additions.length)
        continue

      let destination = data.find(item => sameLabel(item, category))
      if (!destination) {
        destination = { ...category, id: availableId(data, category.id), groupList: [] }
        data.push(destination)
      }

      let ordinal = 1
      let row = findCatalogRow(destination.groupList, group, ordinal)
      for (const site of additions) {
        while (!hasSpace(row, site))
          row = findCatalogRow(destination.groupList, group, ++ordinal)

        row.siteList.push({ ...site, id: availableId(row.siteList, site.id) })
        added += 1
      }
    }
  }

  return { data, added }
}
