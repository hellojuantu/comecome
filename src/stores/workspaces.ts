import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { parseStoredJson } from '@/domain/stored-json'
import { parseWorkspaceLibrary } from '@/domain/workspaces'
import type { Workspace, WorkspaceDraft, WorkspaceLibrary } from '@/domain/workspaces'

const storageKey = 'c2tab.workspaces'

function loadLibrary() {
  const raw = localStorage.getItem(storageKey)
  return raw === null ? { activeId: null, workspaces: [] } : parseWorkspaceLibrary(parseStoredJson<unknown>(raw))
}

function matchesSnapshot(current: Workspace, original: Workspace) {
  return current.id === original.id
    && current.name === original.name
    && current.links.length === original.links.length
    && current.links.every((link, i) => link.title === original.links[i].title && link.url === original.links[i].url)
}

export const useWorkspaceStore = defineStore('workspaces', () => {
  const library = shallowRef(loadLibrary())
  const active = computed(() => library.value?.workspaces.find(item => item.id === library.value?.activeId))

  useEventListener(window, 'storage', (event) => {
    if (event.storageArea === localStorage && (event.key === storageKey || event.key === null))
      library.value = loadLibrary()
  })

  function change(apply: (latest: WorkspaceLibrary) => boolean) {
    return navigator.locks.request(storageKey, () => {
      const latest = loadLibrary()
      if (!latest || !apply(latest)) {
        library.value = latest
        return false
      }
      localStorage.setItem(storageKey, JSON.stringify(latest))
      library.value = latest
      return true
    })
  }

  function save(draft: WorkspaceDraft, original?: Workspace) {
    return change((latest) => {
      if (original) {
        const current = latest.workspaces.find(item => matchesSnapshot(item, original))
        if (!current)
          return false
        Object.assign(current, draft)
      }
      else {
        const created = { ...draft, id: crypto.randomUUID() }
        latest.workspaces.push(created)
        latest.activeId = created.id
      }
      return true
    })
  }

  function activate(id: string) {
    return change((latest) => {
      if (!latest.workspaces.some(item => item.id === id))
        return false
      latest.activeId = id
      return true
    })
  }

  function remove(original: Workspace) {
    return change((latest) => {
      const index = latest.workspaces.findIndex(item => matchesSnapshot(item, original))
      if (index === -1)
        return false
      latest.workspaces.splice(index, 1)
      if (latest.activeId === original.id)
        latest.activeId = latest.workspaces[index]?.id ?? latest.workspaces[index - 1]?.id ?? null
      return true
    })
  }

  return { library, active, save, activate, remove }
})
