<script setup lang="ts">
const { t } = useSettingStore()
</script>

<template>
  <section class="about" aria-labelledby="about-title">
    <h2 id="about-title">
      ComeCome
    </h2>
    <p>{{ t('书签和偏好设置保存在当前浏览器中。', 'ComeCome saves your bookmarks and preferences in this browser.') }}</p>
    <a href="https://github.com/hellojuantu/comecome" target="_blank" rel="noopener noreferrer">GitHub</a>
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

a {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
