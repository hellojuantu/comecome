<script setup lang="ts">
import { NButton, NInput, NModal } from 'naive-ui'
import { useModalStore } from '@/stores/modal'
import { useSettingStore } from '@/stores/setting'

const modalStore = useModalStore()
const { t } = useSettingStore()
function submitOnEnter(event: KeyboardEvent) {
  if (!event.isComposing && event.keyCode !== 229) {
    event.preventDefault()
    modalStore.handleCommit()
  }
}
</script>

<template>
  <NModal
    v-model:show="modalStore.modalVisible"
    preset="dialog"
    :title="modalStore.title"
    :aria-label="modalStore.title"
    :show-icon="false"
    :closable="false"
    :auto-focus="true"
    :mask-closable="!modalStore.saving"
    :close-on-esc="!modalStore.saving"
  >
    <div>
      <p v-if="modalStore.action === 'quick-add'" class="edit-location">
        {{ t('保存到「快速收藏」', 'Save to Quick saves') }}
      </p>
      <NInput
        v-model:value="modalStore.inputValues.name"
        :status="modalStore.error === 'name' ? 'error' : undefined"
        :input-props="modalStore.error === 'name' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-name-error' } : undefined"
        :placeholder="t('名称', 'Name')"
        :disabled="modalStore.saving"
        class="edit-field"
        @keydown.enter="submitOnEnter"
      />
      <p v-if="modalStore.error === 'name'" id="bookmark-name-error" class="edit-error" role="alert">
        {{ t('请输入名称。', 'Enter a name.') }}
      </p>
      <NInput
        v-if="modalStore.target === 'site'"
        v-model:value="modalStore.inputValues.url"
        :placeholder="t('链接', 'URL')"
        :disabled="modalStore.saving"
        class="edit-field"
        :status="modalStore.error === 'url' ? 'error' : undefined"
        :input-props="modalStore.error === 'url' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-url-error' } : undefined"
        @keydown.enter="submitOnEnter"
      />
      <p v-if="modalStore.error === 'url'" id="bookmark-url-error" class="edit-error" role="alert">
        {{ t('请输入有效的网址。', 'Enter a valid web URL.') }}
      </p>
      <NInput
        v-if="modalStore.target === 'site' && modalStore.action !== 'quick-add'"
        v-model:value="modalStore.inputValues.favicon"
        :placeholder="t('图标链接（选填）', 'Icon URL (optional)')"
        :status="modalStore.error === 'favicon' ? 'error' : undefined"
        :input-props="modalStore.error === 'favicon' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-icon-error' } : undefined"
        :disabled="modalStore.saving"
        class="edit-field"
        @keydown.enter="submitOnEnter"
      />
      <p v-if="modalStore.error === 'favicon'" id="bookmark-icon-error" class="edit-error" role="alert">
        {{ t('请输入有效的图标网址或相对路径。', 'Enter a valid icon URL or relative path.') }}
      </p>
      <p v-if="modalStore.error === 'save'" class="edit-error" role="alert">
        {{ t('保存失败，请重试。', 'Could not save. Try again.') }}
      </p>
    </div>
    <template #action>
      <div class="dialog-actions">
        <NButton :disabled="modalStore.saving" @click="modalStore.handleCancel">
          {{ t('取消', 'Cancel') }}
        </NButton>
        <NButton v-if="modalStore.action === 'update'" type="error" @click="modalStore.handleDelete">
          {{ t('删除', 'Delete') }}
        </NButton>
        <NButton type="primary" :loading="modalStore.saving" @click="modalStore.handleCommit">
          {{ modalStore.action === 'quick-add' ? t('保存', 'Save') : t('应用', 'Apply') }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.edit-location {
  margin: 0 0 0.25rem;
  color: var(--text-c-1);
  font-size: 0.875rem;
}

.edit-field {
  margin-block: 0.5rem;
}

.edit-error {
  margin: -0.25rem 0 0.5rem;
  font-size: 0.875rem;
}

@media (any-pointer: coarse) {
  .edit-field :deep(input) {
    font-size: max(16px, 1rem);
  }
}

.dialog-actions {
  display: flex;
  column-gap: 0.75rem;
}
</style>
