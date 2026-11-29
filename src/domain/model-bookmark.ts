import type { ModelBookmark } from '../types/site'

export const MODEL_BOOKMARK_BATCH_SIZE = 50
export const MODEL_BOOKMARK_REQUEST_BYTES = 512 * 1024
export const MODEL_BOOKMARK_TITLE_LIMIT = 512
export const MODEL_BOOKMARK_URL_LIMIT = 8192

const suggestionTextLimits = { group: 128, title: MODEL_BOOKMARK_TITLE_LIMIT, tag: 64 }

export function readModelSuggestionText(field: keyof typeof suggestionTextLimits, value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > suggestionTextLimits[field])
    throw new Error(`Invalid suggested ${field}`)
  return value.trim()
}

export function readModelSuggestionTags(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 8)
    throw new Error('Invalid suggested tags')
  return value.map(tag => readModelSuggestionText('tag', tag))
}

// A grouping proposal must assign each selected bookmark to exactly one nonempty group.
export function readModelGroups(value: unknown, bookmarks: readonly ModelBookmark[]) {
  if (!Array.isArray(value) || value.length > bookmarks.length)
    throw new Error('Invalid groups')
  const remaining = new Set(bookmarks.map(bookmark => bookmark.id))
  const groups = value.map((group: unknown) => {
    if (!group || typeof group !== 'object' || !('name' in group) || !('bookmarkIds' in group)
      || !Array.isArray(group.bookmarkIds) || !group.bookmarkIds.length)
      throw new Error('Invalid group')
    const name = readModelSuggestionText('group', group.name)
    const bookmarkIds = group.bookmarkIds.map((id: unknown) => {
      if (typeof id !== 'number' || !remaining.delete(id))
        throw new Error('Unknown or repeated bookmark')
      return id
    })
    return { name, bookmarkIds }
  })
  if (remaining.size)
    throw new Error('Missing bookmarks')
  return groups
}

interface ModelBookmarkBatch {
  start: number
  end: number
  eligible: boolean
}

export function serializeModelBookmarkRequest(bookmarks: readonly ModelBookmark[]): string {
  return JSON.stringify({ bookmarks })
}

const utf8 = new TextEncoder()
const emptyRequestBytes = utf8.encode(serializeModelBookmarkRequest([])).length

export function modelBookmarkBatches(bookmarks: readonly ModelBookmark[]): ModelBookmarkBatch[] {
  const ranges: ModelBookmarkBatch[] = []
  let start = 0
  let bytes = emptyRequestBytes
  let eligible = true

  for (const [index, bookmark] of bookmarks.entries()) {
    const valid = bookmark.title.length <= MODEL_BOOKMARK_TITLE_LIMIT && !!bookmark.title.trim()
      && bookmark.url.length <= MODEL_BOOKMARK_URL_LIMIT
    // Invalid records stay in the preview. Their batch cannot be sent.
    const itemBytes = valid ? utf8.encode(JSON.stringify(bookmark)).length : 0
    const count = index - start
    if (count === MODEL_BOOKMARK_BATCH_SIZE || (count > 0 && bytes + 1 + itemBytes > MODEL_BOOKMARK_REQUEST_BYTES)) {
      ranges.push({ start, end: index, eligible })
      start = index
      bytes = emptyRequestBytes
      eligible = true
    }

    bytes += itemBytes + (index > start ? 1 : 0)
    eligible &&= valid
  }

  if (start < bookmarks.length)
    ranges.push({ start, end: bookmarks.length, eligible })
  return ranges
}

export function toModelBookmark(bookmark: ModelBookmark): ModelBookmark {
  const { origin, pathname } = new URL(bookmark.url)
  const url = origin + pathname
  // Browser bookmark titles can contain the original URL. Keep the replacement path literal.
  const title = bookmark.title.replaceAll(bookmark.url, () => url)
  return { id: bookmark.id, title, url }
}
