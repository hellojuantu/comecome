import { fileURLToPath } from 'node:url'
import Vue from '@vitejs/plugin-vue'
import Unocss from 'unocss/vite'
import { defineConfig } from 'vite'

const localServer = { host: '127.0.0.1', port: 1890, strictPort: true }

export default defineConfig({
  plugins: [Vue(), Unocss()],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // vuedraggable also imports Vue through CommonJS. Share the browser runtime.
      { find: /^vue$/, replacement: 'vue/dist/vue.runtime.esm-bundler.js' },
    ],
  },
  build: {
    rollupOptions: {
      input: ['index.html', 'privacy.html', 'terms.html', 'zh/privacy.html', 'zh/terms.html'],
    },
  },
  server: localServer,
  preview: localServer,
})
