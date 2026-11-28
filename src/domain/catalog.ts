import type { BuiltInCatalogSource } from '../types/setting'
import type { Category, Group, Site } from '../types/site'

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

function restoreGeneratedGroups(current: Group[], catalog: Group[]): Group[] {
  const destinationByOverflow = new Map<Group, Group>()
  for (const row of current) {
    if (!row.siteList.length)
      continue

    const template = catalog.find((item) => {
      const suffix = row.name.slice(item.name.length)
      return row.name.startsWith(item.name) && /^ (?:[2-9]|[1-9]\d+)$/.test(suffix)
        && row.enName === (item.enName && item.enName + suffix)
        && row.id === availableId(current.filter(group => group !== row), item.id)
        && row.siteList.some(site => item.siteList.some(known => known.url === site.url))
    })
    const destination = template && current.find(group => group.id === template.id && sameLabel(group, template))
    if (destination)
      destinationByOverflow.set(row, destination)
  }

  const sitesByGroup = new Map<Group, Site[]>()
  for (const [overflow, destination] of destinationByOverflow) {
    const siteList = sitesByGroup.get(destination) ?? [...destination.siteList]
    for (const site of overflow.siteList)
      siteList.push({ ...site, id: availableId(siteList, site.id) })
    sitesByGroup.set(destination, siteList)
  }

  return current.filter(group => !destinationByOverflow.has(group)).map((group) => {
    const siteList = sitesByGroup.get(group)
    return siteList ? { ...group, siteList } : group
  })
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
      groupList: restoreGeneratedGroups(category.groupList, groups).map((group) => {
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
