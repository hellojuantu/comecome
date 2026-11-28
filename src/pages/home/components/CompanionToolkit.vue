<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { readSiteTree } from '@/domain/site-tree'
import type { Category } from '@/types'
import {
  LocalCompanionError,
  getLocalCompanionStatus,
  isLocalCompanionOrigin,
  readSharedCatalog,
  writeSharedCatalog,
} from '@/utils/local-companion'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

interface SharedCatalog {
  catalog: Category[] | null
  revision: string
}

const settings = useSettingStore()
const { t } = settings
const site = useSiteStore()
const connection = ref<'checking' | 'setup' | 'ready'>(isLocalCompanionOrigin() ? 'checking' : 'setup')
const shared = shallowRef<SharedCatalog>()
const pending = ref(false)
const showAll = ref(false)
const status = ref('')
const rows = computed(() => shared.value?.catalog?.flatMap(category =>
  category.groupList.flatMap(group => group.siteList.map(bookmark => ({
    name: settings.bookmarkLabel(bookmark),
    group: settings.bookmarkLabel(group),
    url: bookmark.url,
  }))),
) ?? [])
const previewRows = computed(() => showAll.value ? rows.value : rows.value.slice(0, 20))

onMounted(async () => {
  if (connection.value === 'checking')
    connection.value = await getLocalCompanionStatus() ? 'ready' : 'setup'
})

function decodeShared(value: unknown): SharedCatalog {
  if (typeof value !== 'object' || value === null || !('catalog' in value) || !('revision' in value)
    || typeof value.revision !== 'string' || !value.revision)
    throw new LocalCompanionError('request-failed')
  const catalog = value.catalog === null ? null : readSiteTree(value.catalog)
  if (catalog === undefined)
    throw new LocalCompanionError('request-failed')
  return { catalog, revision: value.revision }
}

async function run(action: () => Promise<void>) {
  pending.value = true
  status.value = ''
  try {
    await action()
  }
  catch (error) {
    if (error instanceof LocalCompanionError && error.code === 'stale') {
      shared.value = undefined
      status.value = t('共享目录已更新。请重新读取后再试。', 'The shared catalog changed. Read it again before saving.')
    }
    else if (error instanceof LocalCompanionError && error.code === 'unavailable') {
      shared.value = undefined
      connection.value = 'setup'
    }
    else {
      status.value = t('无法访问本机桥接服务。请确认服务已启动。', 'The local companion is unavailable. Check that it is running.')
    }
  }
  finally {
    pending.value = false
  }
}

function read() {
  return run(async () => {
    shared.value = decodeShared(await readSharedCatalog())
    showAll.value = false
    if (shared.value.catalog === null)
      status.value = t('目前没有共享目录。', 'No catalog is shared yet.')
  })
}

function share() {
  const catalog = site.customCatalog
  if (!catalog)
    return

  return run(async () => {
    const snapshot = shared.value ?? decodeShared(await readSharedCatalog())
    if (snapshot.catalog !== null && !window.confirm(t('用此浏览器的自定义目录替换已经共享的目录？', 'Replace the shared catalog with this browser’s custom catalog?')))
      return
    shared.value = decodeShared(await writeSharedCatalog(catalog, snapshot.revision))
    status.value = t('自定义目录已共享到本机桥接服务。', 'The custom catalog is shared with the local companion.')
  })
}

async function apply() {
  const catalog = shared.value?.catalog
  if (!catalog || !window.confirm(t('用预览中的书签替换此浏览器的自定义目录？', 'Replace this browser’s custom catalog with the bookmarks in the preview?')))
    return

  pending.value = true
  status.value = ''
  try {
    if (await site.saveCustomCatalog(catalog))
      status.value = t('自定义目录已更新。', 'Custom catalog updated.')
    else
      status.value = t('另一个标签页已更新自定义目录。请刷新此页后再应用共享内容。', 'Another tab changed your custom catalog. Reload before applying the shared catalog.')
  }
  catch {
    status.value = t('浏览器未能保存共享目录。', 'Your browser could not save the shared catalog.')
  }
  finally {
    pending.value = false
  }
}

function stopSharing() {
  const snapshot = shared.value
  if (!snapshot?.catalog || !window.confirm(t('删除桥接服务上的共享副本？', 'Delete the copy stored by the local companion?')))
    return

  return run(async () => {
    shared.value = decodeShared(await writeSharedCatalog(null, snapshot.revision))
    status.value = t('已删除共享副本。', 'Shared copy deleted.')
  })
}
</script>

<template>
  <section class="tool-panel" aria-labelledby="companion-heading">
    <header class="tool-header">
      <h2 id="companion-heading">
        {{ t('本机连接', 'Local connections') }}
      </h2>
    </header>
    <p v-if="connection === 'checking'" class="tool-description" role="status">
      {{ t('正在检查本机服务…', 'Checking the local companion…') }}
    </p>
    <p v-else-if="connection === 'setup'" class="tool-description">
      {{ t('要与桌面 AI 助手共享书签，请按指南启动本机服务，并在它提供的地址打开 C2Tab。', 'To share bookmarks with a desktop AI app, start the local companion and open C2Tab at its address.') }}
    </p>
    <template v-else>
      <section class="companion-section">
        <h3>{{ t('共享目录', 'Shared catalog') }}</h3>
        <p class="tool-description">
          {{ t('已连接的桌面 AI 助手可以通过 MCP 读取和修改这份书签副本。', 'Your connected desktop AI app can read and edit the shared copy of your bookmarks through MCP.') }}
        </p>
        <div class="tool-actions">
          <button class="tool-button" type="button" :disabled="pending || !site.customCatalog" @click="share">
            {{ t('共享自定义目录', 'Share custom catalog') }}
          </button>
          <button class="tool-button" type="button" :disabled="pending" @click="read">
            {{ t('读取共享目录', 'Read shared catalog') }}
          </button>
        </div>
      </section>
      <section v-if="shared?.catalog" class="companion-section">
        <h3>{{ t('共享目录预览', 'Shared catalog preview') }}</h3>
        <p class="tool-description">
          {{ t(`${rows.length} 个书签`, `${rows.length} bookmarks`) }}
        </p>
        <p class="tool-description">
          {{ t('请先核对共享副本。应用后，这份副本将替换浏览器中整个自定义目录。', 'Review the shared copy before applying it. It will replace your entire custom catalog in this browser.') }}
        </p>
        <ul class="companion-bookmarks">
          <li v-for="(row, index) in previewRows" :key="index">
            <strong>{{ row.name }}</strong>
            <span>{{ row.group }} · {{ row.url }}</span>
          </li>
        </ul>
        <div class="tool-actions">
          <button v-if="rows.length > 20" class="tool-button" type="button" @click="showAll = !showAll">
            {{ showAll ? t('只显示前 20 个', 'Show first 20') : t('显示全部书签', 'Show all bookmarks') }}
          </button>
          <button class="tool-button" type="button" :disabled="pending" @click="apply">
            {{ t('替换自定义目录', 'Replace custom catalog') }}
          </button>
          <button class="tool-button quiet" type="button" :disabled="pending" @click="stopSharing">
            {{ t('删除共享副本', 'Delete shared copy') }}
          </button>
        </div>
      </section>
      <p v-if="status" role="status">
        {{ status }}
      </p>
    </template>
    <a class="setup-link" href="https://github.com/hellojuantu/c2tab/blob/main/docs/local-companion.md" target="_blank" rel="noopener noreferrer">
      {{ t('本机设置指南', 'Local setup guide') }}
    </a>
  </section>
</template>

<style scoped>
.companion-section { display: grid; gap: .65rem; }
.companion-section + .companion-section { padding-top: 1.25rem; border-top: 1px solid var(--tool-line); }
.setup-link { justify-self: start; padding-block: .45rem; text-decoration: underline; text-underline-offset: .2em; }
.companion-bookmarks {
  display: grid;
  max-height: 18rem;
  list-style: none;
  overflow-y: auto;
  padding: 0;
}
.companion-bookmarks li { display: grid; gap: .15rem; padding: .5rem 0; border-top: 1px solid var(--tool-line); overflow-wrap: anywhere; }
.companion-bookmarks span { color: var(--text-c-1); font-size: .875rem; }
</style>
