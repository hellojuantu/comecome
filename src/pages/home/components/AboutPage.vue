<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useSettingStore } from '@/stores/setting'

const { t } = useSettingStore()
</script>

<template>
  <section class="about" aria-labelledby="about-title">
    <h2 id="about-title">
      C2Tab
    </h2>
    <p>{{ t('少一点干扰，多一点专注。', 'Less noise. More focus.') }}</p>
    <p>{{ t('为 AI 时代设计的极简起始页。', 'A minimal start page for the AI era.') }}</p>
    <div class="about-links">
      <a href="https://github.com/hellojuantu/c2tab" target="_blank" rel="noopener noreferrer">GitHub</a>
      <RouterLink to="/setting/connections">
        {{ t('本机连接（测试版）', 'Local connections (beta)') }}
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
.about {
  width: min(100%, 1050px);
  margin: 0 auto;
  padding-block: 12px 24px;
  color: var(--text-c);
  font-size: 15px;
}

h2 {
  margin: 0 0 8px;
  font-size: 20px;
}

p {
  margin: 0 0 16px;
  color: var(--text-c-1);
  line-height: 1.5;
}

.about-links { display: flex; flex-wrap: wrap; gap: .75rem 1.25rem; }

a {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
