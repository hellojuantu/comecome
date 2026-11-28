import preset from '@/preset.json'
import type { Category, Site } from '@/types'

export const PREVIEW_GROUPS = preset.previewGroups

type DailyBookmark = Pick<Site, 'id' | 'name' | 'enName' | 'url'>
const sites = preset.data.flatMap(category => category.groupList.flatMap<DailyBookmark>(group => group.siteList))

export function dailyBookmark(date: Date) {
  const picks = preset.dailyBookmarkIds
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const id = picks.at(day % picks.length)
  return sites.find(site => site.id === id)
}

export function copyBuiltInCatalog(): Category[] {
  return JSON.parse(JSON.stringify(preset.data))
}
