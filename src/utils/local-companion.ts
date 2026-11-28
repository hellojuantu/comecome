import { companionPaths, isLocalModelProvider, modelProviderHeader } from '../types/companion'
import type { LocalModelProvider } from '../types/companion'
import type { ModelBookmark } from '../types/site'

export class LocalCompanionError extends Error {
  constructor(readonly code: 'unavailable' | 'stale' | 'model-changed' | 'request-failed') {
    super(code)
  }
}

export function isLocalCompanionOrigin(): boolean {
  return location.protocol === 'http:' && location.hostname === '127.0.0.1'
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
    if (typeof status === 'object' && status !== null && 'provider' in status) {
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

export function requestBookmarkSuggestions(bookmarks: ModelBookmark[], provider: LocalModelProvider): Promise<unknown> {
  return request(companionPaths.organize, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [modelProviderHeader]: provider },
    body: JSON.stringify({ bookmarks }),
  })
}

export function readSharedCatalog(): Promise<unknown> {
  return request(companionPaths.catalog)
}

export function writeSharedCatalog(catalog: unknown, revision: string): Promise<unknown> {
  return request(companionPaths.catalog, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': revision },
    body: JSON.stringify({ catalog }),
  })
}
