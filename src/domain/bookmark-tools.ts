import type { Category, Group, Site } from '../types/site'
import { addCategory, addGroup, addSite, createSiteIdAllocator } from './site-tree.ts'

interface BookmarkPosition {
  category: number
  group: number
  site: number
}

interface Destination {
  categoryName: string
  groupName: string
  revision: string
}

export class BookmarkToolError extends Error {
  readonly code: 'invalid-input' | 'conflict' | 'editing'

  constructor(code: BookmarkToolError['code'], message: string) {
    super(message)
    this.code = code
  }
}

const textSchema = { type: 'string', minLength: 1, maxLength: 512 }
const nameSchema = { ...textSchema, maxLength: 128 }
const urlSchema = { ...textSchema, maxLength: 8192 }
const destinationProperties = { categoryName: nameSchema, groupName: nameSchema, revision: textSchema }

function inputSchema<T extends Record<string, object>>(properties: T) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}

const positionsSchema = {
  type: 'array',
  minItems: 1,
  maxItems: 500,
  items: inputSchema({
    category: { type: 'integer', minimum: 0 },
    group: { type: 'integer', minimum: 0 },
    site: { type: 'integer', minimum: 0 },
  }),
}

export const bookmarkToolSchemas = {
  list: inputSchema({}),
  search: inputSchema({ query: textSchema }),
  add: inputSchema({ ...destinationProperties, title: textSchema, url: urlSchema }),
  organize: inputSchema({ ...destinationProperties, positions: positionsSchema }),
  delete: inputSchema({ revision: textSchema, positions: positionsSchema }),
}

export function readFields(input: unknown, required: string[]): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BookmarkToolError('invalid-input', 'Expected an object.')
  const fields = Object.fromEntries(Object.entries(input))
  if (!required.every(key => Object.hasOwn(fields, key)) || Object.keys(fields).some(key => !required.includes(key)))
    throw new BookmarkToolError('invalid-input', 'Unexpected or missing fields.')
  return fields
}

function readText(value: unknown, schema = textSchema): string {
  // JSON Schema maxLength counts Unicode code points.
  if (typeof value !== 'string' || !value.trim() || [...value].length > schema.maxLength)
    throw new BookmarkToolError('invalid-input', 'Expected non-empty text within the field length limit.')
  return value.trim()
}

function readDestination(input: Record<string, unknown>): Destination {
  return {
    categoryName: readText(input.categoryName, nameSchema),
    groupName: readText(input.groupName, nameSchema),
    revision: readText(input.revision),
  }
}

export function readSearchInput(input: unknown) {
  return readText(readFields(input, bookmarkToolSchemas.search.required).query)
}

export function readAddInput(input: unknown) {
  const fields = readFields(input, bookmarkToolSchemas.add.required)
  return { ...readDestination(fields), title: readText(fields.title), url: readText(fields.url, urlSchema) }
}

function readIndex(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new BookmarkToolError('invalid-input', 'Bookmark positions must be zero-based non-negative integers.')
  return value
}

function readPositions(value: unknown) {
  const { minItems, maxItems, items } = positionsSchema
  if (!Array.isArray(value) || value.length < minItems || value.length > maxItems)
    throw new BookmarkToolError('invalid-input', `Select between ${minItems} and ${maxItems} bookmark positions.`)
  return value.map((entry): BookmarkPosition => {
    const position = readFields(entry, items.required)
    return { category: readIndex(position.category), group: readIndex(position.group), site: readIndex(position.site) }
  })
}

export function readOrganizeInput(input: unknown) {
  const fields = readFields(input, bookmarkToolSchemas.organize.required)
  const positions = readPositions(fields.positions)
  return { ...readDestination(fields), positions }
}

export function readDeleteInput(input: unknown) {
  const fields = readFields(input, bookmarkToolSchemas.delete.required)
  return { positions: readPositions(fields.positions), revision: readText(fields.revision) }
}

export function searchBookmarks(catalog: Category[], query: string) {
  const search = query.toLowerCase()
  return catalog.flatMap((category, ci) => category.groupList.flatMap((group, gi) =>
    group.siteList.flatMap((site, si) => {
      const values = [category.name, category.enName, group.name, group.enName, site.name, site.enName, site.url, ...site.tags ?? []]
      return values.some(value => value?.toLowerCase().includes(search))
        ? [{ position: { category: ci, group: gi, site: si }, site }]
        : []
    }),
  ))
}

function namedIndex(records: { name: string; enName?: string }[], name: string) {
  const matches = records.flatMap((record, index) => (record.name === name || record.enName === name) ? [index] : [])
  if (matches.length > 1)
    throw new BookmarkToolError('invalid-input', 'The destination name is ambiguous. Use a unique category and group name.')
  return matches[0] ?? -1
}

function destination(catalog: Category[], input: Destination, newId: () => number) {
  let ci = namedIndex(catalog, input.categoryName)
  if (ci === -1) {
    ci = catalog.length
    addCategory(catalog, { id: newId(), name: input.categoryName, groupList: [] })
  }
  const groups = catalog[ci].groupList
  let gi = namedIndex(groups, input.groupName)
  if (gi === -1) {
    gi = groups.length
    addGroup(catalog, ci, { id: newId(), name: input.groupName, siteList: [] })
  }
  return { category: ci, group: gi, target: groups[gi] }
}

export function addBookmark(catalog: Category[], input: ReturnType<typeof readAddInput>): BookmarkPosition {
  const newId = createSiteIdAllocator(catalog)
  const target = destination(catalog, input, newId)
  if (addSite(catalog, target.category, target.group, { id: newId(), name: input.title, url: input.url }))
    throw new BookmarkToolError('invalid-input', 'Enter a valid HTTP or HTTPS bookmark URL.')
  return { category: target.category, group: target.group, site: target.target.siteList.length - 1 }
}

function selectBookmarks(catalog: Category[], positions: BookmarkPosition[]) {
  const seen = new Set<Site>()
  return positions.map((position): { source: Group; site: Site } => {
    const source = catalog[position.category]?.groupList[position.group]
    const site = source?.siteList[position.site]
    if (!site || seen.has(site))
      throw new BookmarkToolError('invalid-input', 'A source bookmark is missing or selected more than once. Read the catalog again.')
    seen.add(site)
    return { source, site }
  })
}

function removeSelectedBookmarks(bookmarks: ReturnType<typeof selectBookmarks>) {
  for (const { source, site } of bookmarks)
    source.siteList.splice(source.siteList.indexOf(site), 1)
}

export function organizeBookmarks(catalog: Category[], input: ReturnType<typeof readOrganizeInput>) {
  const bookmarks = selectBookmarks(catalog, input.positions)
  const target = destination(catalog, input, createSiteIdAllocator(catalog))
  removeSelectedBookmarks(bookmarks)
  target.target.siteList.push(...bookmarks.map(bookmark => bookmark.site))
}

export function deleteBookmarks(catalog: Category[], positions: BookmarkPosition[]) {
  removeSelectedBookmarks(selectBookmarks(catalog, positions))
}
