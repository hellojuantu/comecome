import { createRequire } from 'node:module'
import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetUno,
} from 'unocss'

const require = createRequire(import.meta.url)
const carbonIcons = require('@iconify-json/carbon/icons.json')

export default defineConfig({
  presets: [
    presetUno(),
    presetAttributify(),
    presetIcons({
      scale: 1.2,
      collections: {
        carbon: () => carbonIcons,
      },
    }),
  ],
})
