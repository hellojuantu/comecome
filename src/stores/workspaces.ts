import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { parseStoredJson } from '@/domain/stored-json'
import { parseWorkspaceLibrary } from '@/domain/workspaces'
import type { WorkspaceDraft, WorkspaceLibrary } from '@/domain/workspaces'

const storageKey = 'c2tab.workspaces'

function loadLibrary() {
  const raw = localStorage.getItem(storageKey)
  return raw === null ? { activeId: null, workspaces: [] } : parseWorkspaceLibrary(parseStoredJson<unknown>(raw))
}

export const useWorkspaceStore = defineStore('workspaces', () => {
  const library = ref(loadLibrary())
  const active = computed(() => library.value?.workspaces.find(item => item.id === library.value?.activeId))

  useEventListener(window, 'storage', (event) => {
    if (event.storageArea === localStorage && (event.key === storageKey || event.key === null))
      library.value = loadLibrary()
  })

  function change(apply: (latest: WorkspaceLibrary) => boolean): boolean {
    const latest = loadLibrary()
    if (!latest || !apply(latest)) {
      library.value = latest
      return false
    }
    localStorage.setItem(storageKey, JSON.stringify(latest))
    library.value = latest
    return true
  }

  function save(draft: WorkspaceDraft, id?: string) {
    return change((latest) => {
      if (id) {
        const current = latest.workspaces.find(item => item.id === id)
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

  function remove(id: string) {
    return change((latest) => {
      const index = latest.workspaces.findIndex(item => item.id === id)
      if (index === -1)
        return false
      latest.workspaces.splice(index, 1)
      if (latest.activeId === id)
        latest.activeId = latest.workspaces[index]?.id ?? latest.workspaces[index - 1]?.id ?? null
      return true
    })
  }

  return { library, active, save, activate, remove }
})
