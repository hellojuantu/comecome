export interface WorkspaceLink {
  title: string
  url: string
}

export interface WorkspaceDraft {
  name: string
  links: WorkspaceLink[]
}

export interface Workspace extends WorkspaceDraft {
  id: string
}

export interface WorkspaceLibrary {
  activeId: string | null
  workspaces: Workspace[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseLink(value: unknown): WorkspaceLink | undefined {
  if (!isRecord(value) || typeof value.title !== 'string' || typeof value.url !== 'string')
    return
  const title = value.title.trim()
  const url = value.url.trim()
  if (!title || !/^https?:\/\/[^/\\]/i.test(url))
    return
  try {
    return { title, url: new URL(url).href }
  }
  catch {
    return undefined
  }
}

export function parseWorkspaceDraft(value: unknown): WorkspaceDraft | undefined {
  if (!isRecord(value) || typeof value.name !== 'string' || !value.name.trim() || !Array.isArray(value.links) || !value.links.length)
    return
  const links: WorkspaceLink[] = []
  for (const item of value.links) {
    const link = parseLink(item)
    if (!link)
      return
    links.push(link)
  }
  return { name: value.name.trim(), links }
}

export function parseWorkspaceLibrary(value: unknown): WorkspaceLibrary | undefined {
  if (!isRecord(value) || !Array.isArray(value.workspaces))
    return
  const ids = new Set<string>()
  const workspaces: Workspace[] = []
  for (const item of value.workspaces) {
    const draft = parseWorkspaceDraft(item)
    if (!draft || !isRecord(item) || typeof item.id !== 'string' || !item.id || ids.has(item.id))
      return
    ids.add(item.id)
    workspaces.push({ ...draft, id: item.id })
  }
  const activeId = value.activeId
  if (workspaces.length === 0 && activeId === null)
    return { workspaces, activeId }
  if (typeof activeId === 'string' && ids.has(activeId))
    return { workspaces, activeId }
}

const starters = [
  {
    intent: /\b(?:coding|programming|develop(?:er|ment)?|code)\b|编程|开发/i,
    en: 'Coding',
    zh: '编程',
    links: [
      { title: 'GitHub', url: 'https://github.com/' },
      { title: 'MDN', url: 'https://developer.mozilla.org/' },
      { title: 'Stack Overflow', url: 'https://stackoverflow.com/' },
    ],
  },
  {
    intent: /\b(?:research|papers?|literature)\b|研究|科研|论文|文献/i,
    en: 'Research',
    zh: '研究',
    links: [
      { title: 'Google Scholar', url: 'https://scholar.google.com/' },
      { title: 'arXiv', url: 'https://arxiv.org/' },
      { title: 'Semantic Scholar', url: 'https://www.semanticscholar.org/' },
    ],
  },
  {
    intent: /\benglish\b|英语|英文/i,
    en: 'English practice',
    zh: '英语学习',
    links: [
      { title: 'British Council LearnEnglish', url: 'https://learnenglish.britishcouncil.org/' },
      { title: 'Cambridge Dictionary', url: 'https://dictionary.cambridge.org/' },
      { title: 'YouGlish', url: 'https://youglish.com/' },
    ],
  },
  {
    intent: /\b(?:office|daily work|meetings?|email)\b|办公|会议|邮件/i,
    en: 'Daily work',
    zh: '日常办公',
    links: [
      { title: 'Gmail', url: 'https://mail.google.com/' },
      { title: 'Google Calendar', url: 'https://calendar.google.com/' },
      { title: 'Notion', url: 'https://www.notion.so/' },
    ],
  },
  {
    intent: /\b(?:entertainment|movies?|games?|gaming)\b|娱乐|电影|游戏/i,
    en: 'Entertainment',
    zh: '影音娱乐',
    links: [
      { title: 'YouTube', url: 'https://www.youtube.com/' },
      { title: 'Netflix', url: 'https://www.netflix.com/' },
      { title: 'Steam', url: 'https://store.steampowered.com/' },
    ],
  },
]

export function suggestWorkspace(intent: string, locale: 'zh-CN' | 'en'): WorkspaceDraft | undefined {
  const starter = starters.find(candidate => candidate.intent.test(intent))
  if (starter)
    return { name: locale === 'zh-CN' ? starter.zh : starter.en, links: starter.links.map(link => ({ ...link })) }
}
