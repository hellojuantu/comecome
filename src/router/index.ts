import { createRouter, createWebHistory } from 'vue-router'

export default createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/pages/home/index.vue'),
      // Home renders its settings panels, so these routes have no nested views.
      children: [
        { path: 'setting', name: 'setting', components: {} },
        { path: 'setting/bookmarks', name: 'edit-bookmarks', components: {} },
        { path: 'setting/about', name: 'settings-about', components: {} },
        { path: 'setting/bookmarks/import', name: 'bookmark-import', components: {} },
        { path: 'setting/connections', name: 'settings-connections', components: {} },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
