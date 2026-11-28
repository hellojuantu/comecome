<script setup lang="ts">
import { readSiteTree } from '@/domain/site-tree'
import type { Category } from '@/types'
import {
  LocalCompanionError,
  getLocalModelProvider,
  isLocalCompanionOrigin,
  readSharedCatalog,
  writeSharedCatalog,
} from '@/utils/local-companion'
import type { LocalModelProvider } from '@/utils/local-companion'

interface SharedCatalog {
  catalog: Category[] | null
  revision: string
}

const settings = useSettingStore()
const { t } = settings
const site = useSiteStore()
const local = isLocalCompanionOrigin()
const provider = ref<LocalModelProvider | null>(null)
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
  if (local)
    provider.value = await getLocalModelProvider()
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

function apply() {
  const catalog = shared.value?.catalog
  if (!catalog || !window.confirm(t('用预览中的书签替换此浏览器的自定义目录？', 'Replace this browser’s custom catalog with the bookmarks in the preview?')))
    return

  if (!site.setCustomCatalogIfCurrent(catalog)) {
    status.value = t('另一个标签页已更新自定义目录。请刷新此页后再应用共享内容。', 'Another tab changed your custom catalog. Reload before applying the shared catalog.')
    return
  }
  settings.setSettings({ catalogSource: 'custom' })
  status.value = t('自定义目录已更新。', 'Custom catalog updated.')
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
  <section class="toolkit-panel" aria-labelledby="companion-heading">
    <h2 id="companion-heading">
      {{ t('本机连接', 'Local connections') }}
    </h2>
    <p v-if="!local">
      {{ t('在本机运行 C2Tab 后，即可连接模型或授权 MCP 客户端访问共享目录。', 'Run C2Tab locally to connect a model or share a catalog with an MCP client.') }}
    </p>
    <template v-else>
      <p v-if="provider === 'ollama'">
        {{ t('模型已连接到本机 Ollama。', 'Ollama is connected on this device.') }}
      </p>
      <p v-else-if="provider === 'openai'">
        {{ t('已连接 OpenAI。只有发起模型操作时，才会发送该次请求的数据。', 'OpenAI is connected. It receives data only when you request a model action.') }}
      </p>
      <p v-else>
        {{ t('当前没有连接模型。', 'No model is connected.') }}
      </p>
      <p>
        {{ t('MCP 客户端只能读取这里共享的书签副本。你可以在应用前预览它的改动。', 'MCP clients use a separate copy of the bookmarks you share here. Review their changes before applying them.') }}
      </p>
      <div class="toolkit-actions">
        <button type="button" :disabled="pending || !site.customCatalog" @click="share">
          {{ t('共享自定义目录', 'Share custom catalog') }}
        </button>
        <button type="button" :disabled="pending" @click="read">
          {{ t('读取共享目录', 'Read shared catalog') }}
        </button>
      </div>
      <div v-if="shared?.catalog">
        <h3>{{ t('共享目录预览', 'Shared catalog preview') }}</h3>
        <p>{{ t(`${rows.length} 个书签`, `${rows.length} bookmarks`) }}</p>
        <ul class="companion-bookmarks">
          <li v-for="(row, index) in previewRows" :key="index">
            <strong>{{ row.name }}</strong>
            <span>{{ row.group }} · {{ row.url }}</span>
          </li>
        </ul>
        <div class="toolkit-actions">
          <button v-if="rows.length > 20" type="button" @click="showAll = !showAll">
            {{ showAll ? t('只显示前 20 个', 'Show first 20') : t('显示全部书签', 'Show all bookmarks') }}
          </button>
          <button type="button" :disabled="pending" @click="apply">
            {{ t('替换自定义目录', 'Replace custom catalog') }}
          </button>
          <button type="button" :disabled="pending" @click="stopSharing">
            {{ t('删除共享副本', 'Delete shared copy') }}
          </button>
        </div>
      </div>
      <p v-if="status" role="status">
        {{ status }}
      </p>
    </template>
    <a href="https://github.com/hellojuantu/c2tab/blob/main/docs/local-companion.md" target="_blank" rel="noopener noreferrer">
      {{ t('本机设置指南', 'Local setup guide') }}
    </a>
  </section>
</template>

<style scoped>
.toolkit-panel {
  display: grid;
  gap: 12px;
}

h2, h3, p, ul {
  margin: 0;
}

h2 { font-size: 1.125rem; }
h3 { margin: 0.5rem 0; font-size: 1rem; }
p, .companion-bookmarks span { color: var(--text-c-1); }
a { justify-self: start; text-decoration: underline; }

.toolkit-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0;
}

button {
  padding: 6px 10px;
  border: 1px solid var(--setting-border-c);
  border-radius: 6px;
  color: var(--text-c);
}

button:disabled { opacity: 0.55; }

.companion-bookmarks {
  display: grid;
  gap: 6px;
  max-height: 18rem;
  margin: 8px 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.companion-bookmarks li {
  display: grid;
  gap: 2px;
  overflow-wrap: anywhere;
}
</style>
