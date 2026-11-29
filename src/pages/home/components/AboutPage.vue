<script setup lang="ts">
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
      <a :href="t('/zh/privacy.html', '/privacy.html')">{{ t('隐私政策', 'Privacy policy') }}</a>
      <a :href="t('/zh/terms.html', '/terms.html')">{{ t('服务条款', 'Terms of service') }}</a>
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
