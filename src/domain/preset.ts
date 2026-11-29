import { providers } from '../types/launcher'
import { destinations } from './search-launcher'
import preset from '@/preset.json'
import type { Category, Site } from '@/types'

export const PREVIEW_GROUPS = preset.previewGroups

type DailyBookmark = Pick<Site, 'id' | 'name' | 'enName' | 'url'>
const groups = preset.data.flatMap(category => category.groupList)
const sites = groups.flatMap<DailyBookmark>(group => group.siteList)

const aiHomeUrls = [
  ...groups.filter(group => group.id === preset.aiGroupId).flatMap(group => group.siteList.map(site => site.url)),
  ...providers.filter(provider => provider !== 'google').map(provider => destinations[provider].home),
]
function homeKey(url: URL) {
  return url.host.replace(/^www\./, '') + url.pathname + url.search + url.hash
}
const aiHomes = new Set(aiHomeUrls.map(address => homeKey(new URL(address))))

export function canMentionBookmark(url: URL) {
  return !aiHomes.has(homeKey(url))
}

export function dailyBookmark(date: Date) {
  const picks = preset.dailyBookmarkIds
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const id = picks.at(day % picks.length)
  return sites.find(site => site.id === id)
}

export function copyBuiltInCatalog(): Category[] {
  return JSON.parse(JSON.stringify(preset.data))
}
