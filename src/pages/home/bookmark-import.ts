import type { BookmarkFolder } from '@/domain/bookmark-review'
import { isWebUrl } from '@/domain/site-tree'

export const MAX_BOOKMARK_FILE_BYTES = 8 * 1024 * 1024

export function parseBrowserBookmarks(html: string): { folders: BookmarkFolder[]; skipped: number } {
  if (html.length > MAX_BOOKMARK_FILE_BYTES)
    throw new Error('Bookmark file exceeds 8 MiB')
  // Template content is inert, including scripts, images and frames in the export.
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content.querySelector('dl')
  if (!root)
    throw new Error('Missing browser bookmark list')

  const folders: BookmarkFolder[] = []
  let skipped = 0
  let count = 0
  function readList(list: Element, path: string[]) {
    if (path.length > 48 || folders.length > 5000)
      throw new Error('Bookmark folder limit exceeded')
    const folder: BookmarkFolder = { path, sites: [] }
    folders.push(folder)
    let pending: string | undefined
    const walker = document.createTreeWalker(list, NodeFilter.SHOW_ELEMENT, {
      acceptNode(node: Element) {
        if (['DL', 'H3', 'A'].includes(node.tagName))
          return NodeFilter.FILTER_ACCEPT
        return ['DT', 'DD', 'P'].includes(node.tagName) ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT
      },
    })
    // Walk siblings in the filtered tree so each nested list is visited exactly once.
    for (let element = walker.firstChild(); element instanceof Element; element = walker.nextSibling()) {
      if (element.tagName === 'H3') {
        pending = element.textContent?.trim() ?? ''
      }
      else if (element.tagName === 'DL') {
        readList(element, pending === undefined ? path : [...path, pending])
        pending = undefined
      }
      else {
        if (++count > 20000)
          throw new Error('Bookmark count exceeds 20,000')
        const url = element.getAttribute('href')?.trim()
        if (!url || !/^https?:\/\//i.test(url) || !isWebUrl(url)) {
          skipped++
          continue
        }
        const name = element.textContent?.trim() || new URL(url).hostname
        const tags = [...new Set((element.getAttribute('tags') ?? '').split(',').map(tag => tag.trim()).filter(Boolean))]
        folder.sites.push(tags.length ? { name, url, tags } : { name, url })
      }
    }
  }

  readList(root, [])
  // The outer DL is the export container, while nested empty folders are user data.
  return { folders: folders.filter(folder => folder.path.length || folder.sites.length), skipped }
}
