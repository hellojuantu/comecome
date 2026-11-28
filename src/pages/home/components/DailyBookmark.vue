<script setup lang="ts">
const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t, bookmarkLabel } = settingStore
const today = new Date()
const dayIndex = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000)

const bookmark = computed(() => {
  const sites = siteStore.visibleData.flatMap(category => category.groupList.flatMap(group => group.siteList))
  return sites[dayIndex % sites.length]
})
</script>

<template>
  <a
    v-if="bookmark"
    class="daily-bookmark"
    :href="bookmark.url"
    :target="settingStore.settings.openInNewTab ? '_blank' : '_self'"
    rel="noopener noreferrer"
  >
    <img src="/img/daily-coast.jpg" alt="" width="1440" height="480" loading="lazy" decoding="async">
    <div class="daily-label">
      <span>{{ t('今日书签', 'Daily bookmark') }}</span>
      <strong>{{ bookmarkLabel(bookmark) }}</strong>
    </div>
  </a>
</template>

<style scoped>
.daily-bookmark {
  position: relative;
  display: flex;
  align-items: flex-end;
  width: min(100%, 1050px);
  min-height: 150px;
  margin: 20px auto 0;
  overflow: hidden;
  isolation: isolate;
  border-radius: 12px;
  background: #132849;
  color: #fff;
}

.daily-bookmark img {
  position: absolute;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 65% 55%;
}

.daily-bookmark::after {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(90deg, #0a1937dc, #0a193740 60%, transparent);
  content: '';
}

.daily-bookmark:hover strong {
  text-decoration: underline;
  text-underline-offset: .18em;
}

.daily-label {
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 22px 24px;
  font-size: 14px;
  line-height: 1.3;
}

.daily-label strong {
  font-size: clamp(20px, 3vw, 28px);
  overflow-wrap: anywhere;
}

@media (max-width: 700px) {
  .daily-bookmark {
    min-height: 126px;
  }

  .daily-label {
    padding: 15px;
  }
}
</style>
