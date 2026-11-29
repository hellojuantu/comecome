import { readModelGroups, readModelSuggestionTags, readModelSuggestionText, serializeModelBookmarkRequest } from '@/domain/model-bookmark'
import { companionPaths, isLocalModelProvider, modelProviderHeader } from '@/types/companion'
import type { LocalModelProvider } from '@/types/companion'
import type { ModelBookmark, ModelSuggestion } from '@/types/site'

export class LocalCompanionError extends Error {
  constructor(readonly code: 'unavailable' | 'model-changed' | 'request-failed') {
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
  if (response.status === 409)
    throw new LocalCompanionError('model-changed')
  if (!response.headers.get('Content-Type')?.startsWith('application/json'))
    throw new LocalCompanionError('unavailable')
  if (!response.ok)
    throw new LocalCompanionError('request-failed')
  return response.json()
}

export async function getLocalModelProvider(): Promise<LocalModelProvider | null> {
  try {
    const status = await request(companionPaths.status)
    if (isRecord(status) && isLocalModelProvider(status.provider))
      return status.provider
  }
  catch {
    // A static build also runs on loopback without the companion.
  }
  return null
}

function readModelSuggestions(raw: unknown, bookmarks: readonly ModelBookmark[]): ReadonlyMap<number, ModelSuggestion> {
  if (!isRecord(raw))
    throw new Error('Invalid suggestions')
  const suggestions = new Map<number, ModelSuggestion>()
  for (const { name, bookmarkIds } of readModelGroups(raw.groups, bookmarks)) {
    for (const id of bookmarkIds)
      suggestions.set(id, { group: name })
  }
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
      if (field === 'titles')
        suggestion.title = readModelSuggestionText('title', value)
      else
        suggestion.tags = readModelSuggestionTags(value)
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
