import { addCategory, addGroup, addSite } from '../src/domain/site-tree.ts'
import { InputError, array, fields, id, integer, label, list, object, string, webUrl } from './contract.mjs'

const coordinate = object({ category: integer, group: integer, site: integer })
const destination = { categoryName: string, groupName: string, revision: string }
const definitions = [
  { name: 'list_bookmarks', description: 'Read the explicitly shared catalog, in display order, with its revision.', inputSchema: object({}) },
  { name: 'search_bookmarks', description: 'Search shared titles, URLs, tags and group names. Results include zero-based positions.', inputSchema: object({ query: string }) },
  { name: 'add_bookmark', description: 'Append one bookmark to a named group. Creates missing groups and categories. Use the current revision.', inputSchema: object({ ...destination, title: string, url: string }) },
  { name: 'organize_bookmarks', description: 'Move bookmarks in the supplied order to the end of a named group. Creates missing groups and categories. Positions are zero-based in the specified revision.', inputSchema: object({ ...destination, positions: array(coordinate) }) },
]

function allSites(catalog) {
  return catalog.flatMap((category, ci) => category.groupList.flatMap((group, gi) =>
    group.siteList.map((site, si) => ({ category, group, site, position: { category: ci, group: gi, site: si } })),
  ))
}

function namedIndex(records, name) {
  const index = records.findIndex(item => item.name === name || item.enName === name)
  if (records.slice(index + 1).some(item => item.name === name || item.enName === name))
    throw new InputError('The destination name is ambiguous. Use a unique group or category name.')
  return index
}

function nextId(catalog) {
  const ids = new Set()
  for (const category of catalog) {
    ids.add(category.id)
    for (const group of category.groupList) {
      ids.add(group.id)
      group.siteList.forEach(site => ids.add(site.id))
    }
  }
  let value = Date.now()
  return () => {
    while (ids.has(value))
      value++
    ids.add(value)
    return value++
  }
}

function getTarget(catalog, categoryName, groupName, newId) {
  const category = label(categoryName, 128)
  const group = label(groupName, 128)
  let ci = namedIndex(catalog, category)
  if (ci === -1) {
    ci = catalog.length
    addCategory(catalog, { id: newId(), name: category, groupList: [] })
  }
  const groups = catalog[ci].groupList
  let gi = namedIndex(groups, group)
  if (gi === -1) {
    gi = groups.length
    addGroup(catalog, ci, { id: newId(), name: group, siteList: [] })
  }
  return { ci, gi, group: groups[gi] }
}

export function bookmarkTools(store, write) {
  const tools = write ? definitions : definitions.slice(0, 2)
  return {
    tools,
    call(name, input) {
      const definition = tools.find(tool => tool.name === name)
      if (!definition)
        throw new InputError('Tool unavailable in this session.')
      fields(input, definition.inputSchema.required)
      const { catalog, revision } = store.read()
      if (name === 'list_bookmarks')
        return { catalog, revision }
      if (name === 'search_bookmarks') {
        const query = label(input.query).toLowerCase()
        const matches = allSites(catalog ?? []).filter(({ category, group, site }) =>
          [category.name, category.enName, group.name, group.enName, site.name, site.enName, site.url, ...site.tags ?? []]
            .some(value => value?.toLowerCase().includes(query)),
        )
        return { revision, matches: matches.map(({ position, site }) => ({ position, site })) }
      }
      if (catalog === null)
        throw new InputError('Share a catalog from C2Tab before writing.')
      if (input.revision !== revision)
        throw new InputError('The shared catalog changed. Read it again.')
      const newId = nextId(catalog)
      const target = getTarget(catalog, input.categoryName, input.groupName, newId)
      if (name === 'add_bookmark') {
        const result = addSite(catalog, target.ci, target.gi, {
          id: newId(), name: label(input.title), url: label(input.url, 8192),
        })
        if (result)
          throw new InputError('Invalid bookmark URL.')
        webUrl(target.group.siteList.at(-1).url)
      }
      else {
        const seen = new Set()
        const moves = list(input.positions, 1, 500).map((position) => {
          fields(position, coordinate.required)
          const sources = catalog[id(position.category)]?.groupList[id(position.group)]?.siteList
          const site = sources?.[id(position.site)]
          if (!site || seen.has(site))
            throw new InputError('Invalid or duplicate source position.')
          seen.add(site)
          return { sources, site }
        })
        for (const { sources, site } of moves)
          sources.splice(sources.indexOf(site), 1)
        target.group.siteList.push(...moves.map(move => move.site))
      }
      return { revision: store.replace(catalog, revision).revision }
    },
  }
}
