import { mergeSettings } from './settings-merge'
import preset from '@/preset.json'
import type { Category, Settings, Site } from '@/types'

export const PREVIEW_GROUPS = preset.previewGroups

type DailyBookmark = Pick<Site, 'id' | 'name' | 'enName' | 'url'>
const sites = preset.data.flatMap(category => category.groupList.flatMap<DailyBookmark>(group => group.siteList))

export function dailyBookmark(date: Date) {
  const picks = preset.dailyBookmarkIds
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const id = picks.at(day % picks.length)
  return sites.find(site => site.id === id)
}

const factorySettings: Settings = {
  ...preset.settings,
  locale: 'auto',
  catalogSource: 'global',
  openInNewTab: true,
  showBanner: true,
}

export function copyPreset(): { data: Category[]; settings: Settings } {
  return { data: JSON.parse(JSON.stringify(preset.data)), settings: initialSettings() }
}

export function initialSettings(cached?: unknown): Settings {
  return mergeSettings(factorySettings, cached)
}
