import type { ModelBookmark } from '../types/site'

export const MODEL_BOOKMARK_BATCH_SIZE = 50
export const MODEL_BOOKMARK_TITLE_LIMIT = 512
export const MODEL_BOOKMARK_URL_LIMIT = 8192

export function toModelBookmark(bookmark: ModelBookmark): ModelBookmark {
  const { origin, pathname } = new URL(bookmark.url)
  const url = origin + pathname
  // Browser bookmark titles can contain the original URL. Keep the replacement path literal.
  const title = bookmark.title.replaceAll(bookmark.url, () => url)
  return { id: bookmark.id, title, url }
}
