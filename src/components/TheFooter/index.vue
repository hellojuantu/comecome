<script setup lang="ts">
defineOptions({
  name: 'TheFooter',
})

const { t } = useSettingStore()
</script>

<template>
  <div mt-44 flex-center gap-x-8>
    <a i-carbon:logo-github icon-btn href="https://github.com/hellojuantu/comecome" target="_blank" rel="noopener noreferrer" :aria-label="t('ComeCome 的 GitHub 仓库', 'ComeCome on GitHub')" />
  </div>
</template>
