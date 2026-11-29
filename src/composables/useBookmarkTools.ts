import { onMounted, onScopeDispose } from 'vue'
import {
  BookmarkToolError,
  addBookmark,
  bookmarkToolSchemas,
  organizeBookmarks,
  readAddInput,
  readFields,
  readOrganizeInput,
  readSearchInput,
  searchBookmarks,
} from '@/domain/bookmark-tools'
import { copySiteTree } from '@/domain/site-tree'
import type { Category } from '@/types/site'
import { useSiteStore } from '@/stores/site'

async function revisionToken(revision: string | null) {
  const bytes = new TextEncoder().encode(JSON.stringify(revision))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function useBookmarkTools() {
  const site = useSiteStore()
  const controller = new AbortController()
  onScopeDispose(() => controller.abort())

  function requireIdleEditor() {
    if (site.hasUnsavedEdits() || site.savingEdits)
      throw new BookmarkToolError('editing', 'A bookmark edit is in progress. Try again after it finishes.')
  }

  async function snapshot() {
    await site.refreshSavedState()
    const rawRevision = site.committedRevision
    const catalog = site.customCatalog ?? null
    return { catalog, rawRevision, revision: await revisionToken(rawRevision) }
  }

  async function change(revision: string, edit: (catalog: Category[]) => void) {
    requireIdleEditor()
    const current = await snapshot()
    if (revision !== current.revision)
      throw new BookmarkToolError('conflict', 'The catalog changed. Read it again before writing.')
    requireIdleEditor()
    const catalog = copySiteTree(current.catalog ?? [])
    edit(catalog)
    if (!await site.saveCustomCatalog(catalog, current.rawRevision))
      throw new BookmarkToolError('conflict', 'The catalog changed. Read it again before writing.')
    return { revision: await revisionToken(JSON.stringify(catalog)), catalog }
  }

  function tool(
    name: string,
    description: string,
    inputSchema: object,
    readOnly: boolean,
    execute: (input: unknown) => Promise<object>,
  ): WebMCP.ModelContextTool {
    return {
      name,
      description,
      inputSchema,
      annotations: { readOnlyHint: readOnly, untrustedContentHint: true },
      async execute(input) {
        try {
          return { ok: true, ...await execute(input) }
        }
        catch (error) {
          return {
            ok: false,
            error: error instanceof BookmarkToolError
              ? { code: error.code, message: error.message }
              : { code: 'storage-unavailable', message: 'Could not read or save bookmarks on this device. Try again.' },
          }
        }
      },
    }
  }

  const tools = [
    tool('list_bookmarks', 'Read this browser’s saved custom bookmarks and their revision. A null catalog means no custom catalog has been saved.', bookmarkToolSchemas.list, true, async (input) => {
      readFields(input, bookmarkToolSchemas.list.required)
      const { catalog, revision } = await snapshot()
      return { catalog, revision }
    }),
    tool('search_bookmarks', 'Search this browser’s saved custom bookmark titles, URLs, tags and group names. Returns zero-based positions and the current revision.', bookmarkToolSchemas.search, true, async (input) => {
      const query = readSearchInput(input)
      const { catalog, revision } = await snapshot()
      return { revision, matches: searchBookmarks(catalog ?? [], query) }
    }),
    tool('add_bookmark', 'Save a bookmark in this browser’s custom catalog. Creates missing categories and groups. Read the latest revision first.', bookmarkToolSchemas.add, false, async (input) => {
      const command = readAddInput(input)
      return change(command.revision, catalog => addBookmark(catalog, command))
    }),
    tool('organize_bookmarks', 'Move selected custom bookmarks in the supplied order to the end of a named group. Use zero-based positions and the latest revision.', bookmarkToolSchemas.organize, false, async (input) => {
      const command = readOrganizeInput(input)
      return change(command.revision, catalog => organizeBookmarks(catalog, command))
    }),
  ]

  onMounted(() => {
    const context = document.modelContext
    if (context) {
      void Promise.all(tools.map(async tool => context.registerTool(tool, { signal: controller.signal })))
        .catch(() => controller.abort())
    }
  })
}
