<script setup lang="ts">
const modalStore = useModalStore()
const { t } = useSettingStore()
const invalidField = ref<'name' | ReturnType<typeof modalStore.handleCommit>>()

function handleAllCommit() {
  invalidField.value = modalStore.inputValues.name.length === 0 ? 'name' : modalStore.handleCommit()
}

function clearInput() {
  invalidField.value = undefined
  modalStore.clearInput()
}
</script>

<template>
  <n-modal
    v-model:show="modalStore.modalVisible"
    preset="dialog"
    :title="modalStore.title"
    :aria-label="modalStore.title"
    :show-icon="false"
    :closable="false"
    :auto-focus="true"
    :on-after-leave="clearInput"
  >
    <div>
      <n-input
        v-model:value="modalStore.inputValues.name"
        :status="invalidField === 'name' ? 'error' : undefined"
        :input-props="invalidField === 'name' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-name-error' } : undefined"
        :placeholder="t('名称', 'Name')"
        class="edit-field"
        @keydown.enter="handleAllCommit"
      />
      <p v-if="invalidField === 'name'" id="bookmark-name-error" class="edit-error" role="alert">
        {{ t('请输入名称。', 'Enter a name.') }}
      </p>
      <n-input
        v-if="modalStore.target === 'site'"
        v-model:value="modalStore.inputValues.url"
        :placeholder="t('链接', 'URL')"
        class="edit-field"
        :status="invalidField === 'url' ? 'error' : undefined"
        :input-props="invalidField === 'url' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-url-error' } : undefined"
        @keydown.enter="handleAllCommit"
      />
      <p v-if="invalidField === 'url'" id="bookmark-url-error" class="edit-error" role="alert">
        {{ t('请输入有效的网址。', 'Enter a valid web URL.') }}
      </p>
      <n-input
        v-if="modalStore.target === 'site'"
        v-model:value="modalStore.inputValues.favicon"
        :placeholder="t('图标链接（选填）', 'Icon URL (optional)')"
        :status="invalidField === 'favicon' ? 'error' : undefined"
        :input-props="invalidField === 'favicon' ? { 'aria-invalid': 'true', 'aria-describedby': 'bookmark-icon-error' } : undefined"
        class="edit-field"
        @keydown.enter="handleAllCommit"
      />
      <p v-if="invalidField === 'favicon'" id="bookmark-icon-error" class="edit-error" role="alert">
        {{ t('请输入有效的图标网址或相对路径。', 'Enter a valid icon URL or relative path.') }}
      </p>
    </div>
    <template #action>
      <div class="dialog-actions">
        <n-button @click="modalStore.handleCancel">
          {{ t('取消', 'Cancel') }}
        </n-button>
        <n-button v-if="modalStore.action === 'update'" type="error" @click="modalStore.handleDelete">
          {{ t('删除', 'Delete') }}
        </n-button>
        <n-button type="primary" text-color="#ffffff" @click="handleAllCommit">
          {{ t('应用', 'Apply') }}
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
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
