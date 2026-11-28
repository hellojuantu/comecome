import preset from '@/preset.json'
import type { Category, Settings } from '@/types'
import { mergeSettings } from './settings-merge'

export function copyPreset(): { data: Category[], settings: Settings } {
  return JSON.parse(JSON.stringify(preset))
}

export function initialSettings(cached: Partial<Settings> | undefined): Settings {
  return mergeSettings(copyPreset().settings, cached)
}
