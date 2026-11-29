import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useSavedStateStore } from './stores/saved-state'
import 'uno.css'
import '@/styles/index.scss'

async function start() {
  const pinia = createPinia()
  const saved = useSavedStateStore(pinia)
  const zh = navigator.language.toLowerCase().startsWith('zh')
  const storageError = zh ? '无法读取此设备上的书签和设置。' : 'Could not read the bookmarks and settings on this device.'

  try {
    await saved.refresh()
  }
  catch {
    createApp({
      render: () => h('main', { role: 'alert' }, [
        h('p', storageError),
        h('button', { type: 'button', onClick: () => location.reload() }, zh ? '重试' : 'Retry'),
      ]),
    }).mount('#app')
    return
  }

  createApp(App).use(pinia).use(router).mount('#app')
}

void start()
