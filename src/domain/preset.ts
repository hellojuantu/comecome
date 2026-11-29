import preset from '../preset.json' with { type: 'json' }
import { providers } from '../types/launcher.ts'
import type { Category, Site } from '../types/site'
import { destinations } from './search-launcher.ts'
import { copySiteTree } from './site-tree.ts'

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

function shuffledDailyIds(cycle: number) {
  const ids = [...preset.dailyBookmarkIds]
  let seed = (Math.imul(cycle, 0x9E3779B1) + 1) >>> 0
  for (let index = ids.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const swap = Math.floor(seed / 2 ** 32 * (index + 1))
    const id = ids[index]
    ids[index] = ids[swap]
    ids[swap] = id
  }
  return ids
}

export function dailyFeature(date: Date) {
  const { dailyImages } = preset
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const daysPerCycle = preset.dailyBookmarkIds.length
  const cycle = Math.floor(day / daysPerCycle)
  const order = shuffledDailyIds(cycle)
  if (order.length > 2 && order[0] === shuffledDailyIds(cycle - 1).at(-1)) {
    const first = order[0]
    order[0] = order[1]
    order[1] = first
  }
  const bookmark = sites.find(site => site.id === order[day - cycle * daysPerCycle])
  const image = dailyImages.at((day % dailyImages.length + dailyImages.length) % dailyImages.length)
  if (bookmark && image)
    return { bookmark, image }
}

export function copyBuiltInCatalog(): Category[] {
  return copySiteTree(preset.data)
}
