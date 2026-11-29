import { addBookmark, bookmarkToolSchemas, organizeBookmarks, readAddInput, readOrganizeInput, readSearchInput, searchBookmarks } from '../src/domain/bookmark-tools.ts'
import { InputError, fields, webUrl } from './contract.mjs'

const definitions = [
  {
    name: 'list_bookmarks',
    description: 'Read the explicitly shared catalog, in display order, with its revision.',
    inputSchema: bookmarkToolSchemas.list,
    read: ({ catalog, revision }) => ({ catalog, revision }),
  },
  {
    name: 'search_bookmarks',
    description: 'Search shared titles, URLs, tags and group names. Results include zero-based positions.',
    inputSchema: bookmarkToolSchemas.search,
    read: ({ catalog, revision }, input) => ({ revision, matches: searchBookmarks(catalog ?? [], readSearchInput(input)) }),
  },
  {
    name: 'add_bookmark',
    description: 'Append one bookmark to a named group. Creates missing groups and categories. Use the current revision.',
    inputSchema: bookmarkToolSchemas.add,
    write(catalog, input) {
      const { category, group, site } = addBookmark(catalog, readAddInput(input))
      webUrl(catalog[category].groupList[group].siteList[site].url)
    },
  },
  {
    name: 'organize_bookmarks',
    description: 'Move bookmarks in the supplied order to the end of a named group. Creates missing groups and categories. Positions are zero-based in the specified revision.',
    inputSchema: bookmarkToolSchemas.organize,
    write: (catalog, input) => organizeBookmarks(catalog, readOrganizeInput(input)),
  },
]

function invoke(store, tool, input) {
  fields(input, tool.inputSchema.required)
  const snapshot = store.read()
  if (tool.read)
    return tool.read(snapshot, input)

  const { catalog, revision } = snapshot
  if (catalog === null)
    throw new InputError('Share a catalog from C2Tab before writing.')
  if (input.revision !== revision)
    throw new InputError('The shared catalog changed. Read it again.')
  tool.write(catalog, input)
  return { revision: store.replace(catalog, revision).revision }
}

export function bookmarkTools(store, writable) {
  const allowed = new Map(definitions.filter(tool => tool.read || (writable && tool.write)).map(tool => [tool.name, tool]))
  return {
    tools: [...allowed.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
    lookup(name) {
      const tool = allowed.get(name)
      if (tool)
        return input => invoke(store, tool, input)
    },
  }
}
