import { createRequire } from 'node:module'
import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetUno,
  transformerDirectives,
} from 'unocss'
import { presetScalpel } from 'unocss-preset-scalpel'

const require = createRequire(import.meta.url)
const carbonIcons = require('@iconify-json/carbon/icons.json')

export default defineConfig({
  shortcuts: {
    'flex-center': 'flex justify-center items-center',
    'icon-btn': 'text-16 inline-block cursor-pointer select-none opacity-75 transition duration-200 ease-in-out hover:opacity-100 hover:text-$primary-c',
  },
  presets: [
    presetUno(),
    presetAttributify(),
    presetIcons({
      scale: 1.2,
      collections: {
        carbon: () => carbonIcons,
      },
    }),
    presetScalpel(),
  ],
  transformers: [
    transformerDirectives(),
  ],
})
