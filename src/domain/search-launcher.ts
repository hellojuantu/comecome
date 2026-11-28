import type { Search, SettingItem } from '../types'

const commands = ['github', 'perplexity', 'chatgpt', 'claude', 'google', 'bing', 'bookmarks'] as const
type Command = typeof commands[number]
type Tool = Exclude<Command, 'bookmarks'>

type Intent = 'web' | 'code' | 'research' | 'bookmarks'
type Query =
  | { kind: 'text'; term: string; intent: Intent }
  | { kind: 'command'; command: Command; term: string }
  | { kind: 'choices'; commands: Command[] }

export function parseLauncherQuery(value: string): Query {
  const term = value.trim()
  if (term.startsWith('@')) {
    const name = term.slice(1).split(/\s+/, 1)[0]
    const argument = term.slice(1 + name.length).trimStart()
    const command = commands.find(item => item === name.toLowerCase())
    if (command)
      return { kind: 'command', command, term: argument }
    return { kind: 'choices', commands: argument ? [] : commands.filter(item => item.startsWith(name.toLowerCase())) }
  }

  let intent: Intent = 'web'
  if (/\b(?:bookmarks?|my saved|that (?:site|tool)|(?:site|tool|page) I (?:saved|use)|(?:find|show|open) (?:me )?(?:my |the |a |that )(?:site|tool|page))\b|书签|收藏夹|我收藏|帮我找|找那个/i.test(term))
    intent = 'bookmarks'
  else if (/\b(?:research|studies|study|papers?|citations?|evidence|systematic review)\b|研究|文献|论文|综述|证据/i.test(term))
    intent = 'research'
  else if (/\b(?:github|java|javascript|typescript|python|rust|golang|docker|kubernetes|api|code|open.source|repositor(?:y|ies)|repos?|library|virtual threads?)\b|源码|代码|开源|编程|虚拟线程|程序库|示例实现/i.test(term))
    intent = 'code'

  return { kind: 'text', term, intent }
}

export const chatTools = {
  chatgpt: { label: 'ChatGPT', url: 'https://chatgpt.com/' },
  claude: { label: 'Claude', url: 'https://claude.ai/' },
  perplexity: { label: 'Perplexity', url: 'https://www.perplexity.ai/' },
}

type SearchAction =
  | { kind: 'open'; label: string; url: string }
  | { kind: 'copy'; label: string; url: string; text: string }

export function engineAction(engine: Search, term: string): SearchAction {
  const url = new URL(engine.url)
  url.searchParams.set(engine.key, term)
  return { kind: 'open', label: engine.enName, url: url.href }
}

export function toolAction(tool: Tool, term: string, engines: readonly SettingItem<Search>[]): SearchAction {
  switch (tool) {
    case 'google':
    case 'bing': {
      const engine = engines.find(item => item.enName.toLowerCase() === tool)
      if (!engine)
        throw new Error(`Missing search engine for @${tool}`)
      return engineAction(engine.value, term)
    }
    case 'github': {
      const url = new URL('https://github.com/search')
      url.searchParams.set('q', term)
      url.searchParams.set('type', 'Repositories')
      return { kind: 'open', label: 'GitHub', url: url.href }
    }
    case 'perplexity': {
      const url = new URL('search?s=o', chatTools.perplexity.url)
      url.searchParams.set('q', term)
      return { kind: 'open', label: chatTools.perplexity.label, url: url.href }
    }
    case 'chatgpt':
    case 'claude':
      return { kind: 'copy', ...chatTools[tool], text: term }
  }
}

export function recommendedTools(intent: Intent): readonly Tool[] {
  if (intent === 'code')
    return ['github', 'chatgpt', 'perplexity']
  if (intent === 'research')
    return ['perplexity', 'chatgpt']
  return intent === 'web' ? ['chatgpt', 'claude', 'perplexity'] : []
}
