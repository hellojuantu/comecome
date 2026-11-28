export const providers = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google'] as const
export type Provider = typeof providers[number]
const commands = ['bookmarks', 'github', 'npm', 'arxiv'] as const
type Command = typeof commands[number]
type Tool = Provider | Exclude<Command, 'bookmarks'>

const actions = ['add', 'settings'] as const
type Action = typeof actions[number]

type Intent = 'web' | 'code' | 'research' | 'bookmarks'
type Query =
  | { kind: 'text'; term: string; intent: Intent }
  | { kind: 'command'; command: Command; term: string }
  | { kind: 'choices'; commands: Command[] }
  | { kind: 'actions'; names: Action[]; argument: string }
  | { kind: 'unknownAction' }

function asksForSavedBookmark(term: string) {
  if (/^my (?:saved|bookmarks?)\b|^(?:在?我的(?:书签|收藏)|我(?:保存|收藏)的)/i.test(term))
    return true

  const asksToFind = /^(?:(?:please|can you|could you|help me|i want to)\s+)*(?:find|show|open|search|look for|where(?:'s| is| are)|which of my)\b/i.test(term)
  if (asksToFind)
    return /\b(?:my (?:saved|bookmarks?|links?|sites?|tools?|pages?)|that (?:bookmark|site|tool|page|link)|i (?:saved|bookmarked|use))\b/i.test(term)

  const asksToFindInChinese = /^(?:请|麻烦|帮我|我想|能不能|你能|可以)*(?:找|查|搜|打开|显示)/.test(term)
  return asksToFindInChinese && /那个|那条|我的(?:书签|收藏)|我(?:之前|以前|曾经)?(?:保存|收藏)/.test(term)
}

export function parseLauncherQuery(value: string): Query {
  const term = value.trim()
  if (term.startsWith('@')) {
    const name = term.slice(1).split(/\s+/, 1)[0]
    const argument = term.slice(1 + name.length).trimStart()
    const command = commands.find(item => item === name.toLowerCase())
    if (command) {
      if (argument.startsWith('/'))
        return { kind: 'unknownAction' }
      return { kind: 'command', command, term: argument }
    }
    return { kind: 'choices', commands: argument ? [] : commands.filter(item => item.startsWith(name.toLowerCase())) }
  }

  if (term.startsWith('/')) {
    const name = term.slice(1).split(/\s+/, 1)[0].toLowerCase()
    const argument = term.slice(1 + name.length).trim()
    const names = actions.filter(action => argument ? (action === 'add' && name === action) : action.startsWith(name))
    return names.length ? { kind: 'actions', names, argument } : { kind: 'unknownAction' }
  }

  let intent: Intent = 'web'
  if (asksForSavedBookmark(term))
    intent = 'bookmarks'
  else if (/\b(?:research|studies|study|papers?|citations?|evidence|systematic review)\b|研究|文献|论文|综述|证据/i.test(term))
    intent = 'research'
  else if (/\b(?:github|java|javascript|typescript|python|rust|golang|docker|kubernetes|api|code|open.source|repositor(?:y|ies)|repos?|library|virtual threads?)\b|源码|代码|开源|编程|虚拟线程|程序库|示例实现/i.test(term))
    intent = 'code'

  return { kind: 'text', term, intent }
}

export const destinations = {
  chatgpt: { label: 'ChatGPT', home: 'https://chatgpt.com/', query: '?hints=search', termParam: 'q' },
  claude: { label: 'Claude', home: 'https://claude.ai/', query: 'new', termParam: 'q' },
  gemini: { label: 'Gemini', home: 'https://gemini.google.com/', query: 'app', termParam: 'q' },
  perplexity: { label: 'Perplexity', home: 'https://www.perplexity.ai/', query: 'search?s=o', termParam: 'q' },
  google: { label: 'Google', home: 'https://www.google.com/', query: 'search', termParam: 'q' },
  github: { label: 'GitHub', home: 'https://github.com/', query: 'search?type=Repositories', termParam: 'q' },
  npm: { label: 'npm', home: 'https://www.npmjs.com/', query: 'search', termParam: 'q' },
  arxiv: { label: 'arXiv', home: 'https://arxiv.org/', query: 'search/?query=&searchtype=all', termParam: 'query' },
} satisfies Record<Tool, { label: string; home: string; query: string; termParam: string }>

export function toolAction(tool: Tool, term: string) {
  const destination = destinations[tool]
  const url = new URL(destination.query, destination.home)
  url.searchParams.set(destination.termParam, term)
  return { label: destination.label, url: url.href }
}
