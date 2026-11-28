import { serializeModelBookmarkRequest } from '@/domain/model-bookmark'
import { readSiteTree } from '@/domain/site-tree'
import { companionPaths, isLocalModelProvider, modelProviderHeader } from '@/types/companion'
import type { LocalModelProvider, SharedCatalogSnapshot } from '@/types/companion'
import type { Category, ModelBookmark, ModelSuggestion } from '@/types/site'

export class LocalCompanionError extends Error {
  constructor(readonly code: 'unavailable' | 'stale' | 'model-changed' | 'request-failed') {
    super(code)
  }
}

export function isLocalCompanionOrigin(): boolean {
  return location.protocol === 'http:' && location.hostname === '127.0.0.1'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function request(path: typeof companionPaths[keyof typeof companionPaths], options?: RequestInit): Promise<unknown> {
  if (!isLocalCompanionOrigin())
    throw new LocalCompanionError('unavailable')

  let response: Response
  try {
    response = await fetch(path, { ...options, cache: 'no-store', redirect: 'error' })
  }
  catch {
    throw new LocalCompanionError('unavailable')
  }
  if (response.status === 412)
    throw new LocalCompanionError('stale')
  if (response.status === 409)
    throw new LocalCompanionError('model-changed')
  if (!response.headers.get('Content-Type')?.startsWith('application/json'))
    throw new LocalCompanionError('unavailable')
  if (!response.ok)
    throw new LocalCompanionError('request-failed')
  return response.json()
}

export async function getLocalCompanionStatus(): Promise<{ provider: LocalModelProvider | null } | null> {
  try {
    const status = await request(companionPaths.status)
    if (isRecord(status)) {
      const provider = status.provider
      if (provider === null || isLocalModelProvider(provider))
        return { provider }
    }
  }
  catch {
    // A static build also runs on loopback without the companion.
  }
  return null
}

export async function getLocalModelProvider(): Promise<LocalModelProvider | null> {
  return (await getLocalCompanionStatus())?.provider ?? null
}

function validText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= limit
}

function readModelSuggestions(raw: unknown, bookmarks: readonly ModelBookmark[]): ReadonlyMap<number, ModelSuggestion> {
  const expected = new Set(bookmarks.map(bookmark => bookmark.id))
  const suggestions = new Map<number, ModelSuggestion>()
  if (!isRecord(raw) || !Array.isArray(raw.groups) || raw.groups.length > bookmarks.length)
    throw new Error('Invalid groups')
  for (const group of raw.groups) {
    if (!isRecord(group) || !validText(group.name, 512) || !Array.isArray(group.bookmarkIds) || !group.bookmarkIds.length)
      throw new Error('Invalid group')
    for (const id of group.bookmarkIds) {
      if (typeof id !== 'number' || !expected.has(id) || suggestions.has(id))
        throw new Error('Unknown or repeated bookmark')
      suggestions.set(id, { group: group.name.trim() })
    }
  }
  if (suggestions.size !== expected.size)
    throw new Error('Missing bookmarks')
  for (const field of ['titles', 'tags'] as const) {
    const data = raw[field]
    if (data === undefined)
      continue
    if (!isRecord(data))
      throw new Error('Invalid suggestions')
    for (const [key, value] of Object.entries(data)) {
      const suggestion = suggestions.get(Number(key))
      if (!suggestion || String(Number(key)) !== key)
        throw new Error('Invalid bookmark')
      if (field === 'titles' && validText(value, 512))
        suggestion.title = value.trim()
      else if (field === 'tags' && Array.isArray(value) && value.length <= 32 && value.every(tag => validText(tag, 128)))
        suggestion.tags = value.map(tag => tag.trim())
      else
        throw new Error('Invalid bookmark metadata')
    }
  }
  return suggestions
}

export async function requestBookmarkSuggestions(bookmarks: readonly ModelBookmark[], provider: LocalModelProvider) {
  const value = await request(companionPaths.organize, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [modelProviderHeader]: provider },
    body: serializeModelBookmarkRequest(bookmarks),
  })
  return readModelSuggestions(value, bookmarks)
}

async function requestCatalog(options?: RequestInit): Promise<SharedCatalogSnapshot> {
  const value = await request(companionPaths.catalog, options)
  if (!isRecord(value) || typeof value.revision !== 'string' || !value.revision)
    throw new LocalCompanionError('request-failed')
  const catalog = value.catalog === null ? null : readSiteTree(value.catalog)
  if (catalog === undefined)
    throw new LocalCompanionError('request-failed')
  return { catalog, revision: value.revision }
}

export function readSharedCatalog() {
  return requestCatalog()
}

export function writeSharedCatalog(catalog: Category[] | null, revision: string) {
  return requestCatalog({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': revision },
    body: JSON.stringify({ catalog }),
  })
}
