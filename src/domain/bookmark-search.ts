import type { Language } from '../types/setting'
import type { Category, Group, Site } from '../types/site'

export interface BookmarkSearchResult {
  site: Site
  category: Category
  group: Group
  href: string
}

const hostingKeywords = '部署 静态 网站 网页 托管 发布 前端 deploy deploying deployment publish hosting host static website frontend'
const researchKeywords = '论文 学术 文献 科研 研究 paper papers academic research literature'
const codeKeywords = '代码 仓库 开源 源码 项目 code coding repository repositories open source projects'
const hostKeywords = new Map([
  ['cloudflare.com', hostingKeywords],
  ['pages.cloudflare.com', hostingKeywords],
  ['vercel.com', hostingKeywords],
  ['netlify.com', hostingKeywords],
  ['github.com', codeKeywords],
  ['gitlab.com', codeKeywords],
  ['gitee.com', codeKeywords],
  ['arxiv.org', researchKeywords],
  ['scholar.google.com', researchKeywords],
  ['semanticscholar.org', researchKeywords],
  ['pubmed.ncbi.nlm.nih.gov', researchKeywords],
  ['figma.com', '设计 原型 界面 协作 design prototype prototyping interface collaboration'],
  ['excalidraw.com', '草图 绘图 白板 sketch diagram diagrams whiteboard'],
  ['openstreetmap.org', '地图 路线 导航 map maps directions navigation'],
])

const fillerWords = new Set((
  'a an the i me my we can you please help find look looking show search for that this where saved to of on '
  + 'and with is was it bookmark bookmarks tool tools site sites website websites '
  + '请 帮 帮我 给 我 我想 想 要 找 找找 查 搜 搜索 一个 一下 那个 这个 的 用来 可以 网站 工具 书签'
).split(' '))

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function matches(text: string, term: string) {
  if (/[\u3400-\u9FFF]/.test(term))
    return text.includes(term)
  return text.startsWith(term) || text.includes(` ${term}`)
}

function scoreBookmark({ site, category, group }: BookmarkSearchResult, url: URL, phrase: string, terms: string[], locale: Language) {
  const primary = normalize(locale === 'en' ? site.enName ?? site.name : site.name)
  const alternate = normalize(locale === 'en' ? site.name : site.enName ?? '')
  const hostname = url.hostname.replace(/^www\./, '')
  const address = normalize(`${url.host.replace(/^www\./, '')}${url.pathname}${url.search}${url.hash}`)
  const tags = (site.tags ?? []).map(normalize)

  if (phrase === primary)
    return 100
  if (phrase === alternate || phrase === address)
    return 99
  if (tags.includes(phrase))
    return 98
  if (!terms.length)
    return 0

  // Every meaningful word must match, even when it matches a different field.
  const fields = [
    primary, alternate, tags.join(' '), address, hostKeywords.get(hostname) ?? '',
    normalize(`${group.name} ${group.enName ?? ''}`), normalize(`${category.name} ${category.enName ?? ''}`),
  ]
  let score = 0
  for (const term of terms) {
    const index = fields.findIndex(field => matches(field, term))
    if (index < 0)
      return 0
    score += fields.length - index
  }
  return score / terms.length
}

export function searchBookmarks(catalog: readonly Category[], query: string, locale: Language, includeMention?: (url: URL) => boolean): BookmarkSearchResult[] {
  const phrase = normalize(query.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, ''))
  if (!phrase && (!includeMention || query.trim()))
    return []

  const words = new Intl.Segmenter(locale, { granularity: 'word' }).segment(phrase)
  const terms = [...new Set(Array.from(words, item => item.segment).filter(term => term !== ' ' && !fillerWords.has(term)))]
  const ranked = new Map<string, { result: BookmarkSearchResult; score: number }>()
  for (const category of catalog) {
    for (const group of category.groupList) {
      for (const site of group.siteList) {
        const url = new URL(site.url)
        if (includeMention && !includeMention(url))
          continue
        const result = { site, category, group, href: url.href }
        const score = phrase ? scoreBookmark(result, url, phrase, terms, locale) : 1
        if (score > (ranked.get(url.href)?.score ?? 0))
          ranked.set(url.href, { result, score })
      }
    }
  }
  const matches = [...ranked.values()].sort((a, b) => b.score - a.score)
  return (includeMention ? matches : matches.slice(0, 5)).map(item => item.result)
}
