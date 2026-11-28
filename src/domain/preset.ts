import { mergeSettings } from './settings-merge'
import preset from '@/preset.json'
import type { Category, Settings } from '@/types'

export const PREVIEW_GROUPS = preset.previewGroups

const factorySettings: Settings = {
  ...preset.settings,
  locale: 'auto',
  catalogSource: 'language',
  autocomplete: true,
  openInNewTab: true,
  showBanner: true,
}

export function copyPreset(): { data: Category[]; settings: Settings } {
  return { data: JSON.parse(JSON.stringify(preset.data)), settings: initialSettings() }
}

export function initialSettings(cached?: unknown): Settings {
  return mergeSettings(factorySettings, cached)
}
