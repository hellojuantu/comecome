<script setup lang="ts">
const modalStore = useModalStore()
const { t } = useSettingStore()
const errorInput = ref(false)

function handleAllCommit() {
  if (modalStore.inputValues.name.length <= 0
      || (modalStore.target === 'site' && modalStore.inputValues.url.length <= 0)) {
    errorInput.value = true
    setTimeout(() => errorInput.value = false, 500)
    return
  }
  modalStore.handleCommit()
  setTimeout(() => errorInput.value = false, 500)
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
    :on-after-leave="modalStore.clearInput"
  >
    <div>
      <n-input
        v-model:value="modalStore.inputValues.name"
        :status="errorInput && modalStore.inputValues.name.length <= 0 ? 'error' : 'success'"
        :placeholder="t('名称', 'Name')"
        class="edit-field"
        @keydown.enter="handleAllCommit"
      />
      <n-input
        v-if="modalStore.target === 'site'"
        v-model:value="modalStore.inputValues.url"
        :placeholder="t('链接', 'URL')"
        class="edit-field"
        :status="errorInput && modalStore.inputValues.url.length <= 0 ? 'error' : 'success'"
        @keydown.enter="handleAllCommit"
      />
      <n-input
        v-if="modalStore.target === 'site'"
        v-model:value="modalStore.inputValues.favicon"
        :placeholder="t('图标链接（选填）', 'Icon URL (optional)')"
        class="edit-field"
        @keydown.enter="handleAllCommit"
      />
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
          {{ t('确认', 'Save') }}
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
.edit-field {
  margin-block: 0.5rem;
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
