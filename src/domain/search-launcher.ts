export const providers = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google'] as const
export type Provider = typeof providers[number]
const commands = [...providers, 'github', 'bookmarks'] as const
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

export const destinations = {
  chatgpt: { label: 'ChatGPT', home: 'https://chatgpt.com/', query: '?hints=search' },
  claude: { label: 'Claude', home: 'https://claude.ai/', query: 'new' },
  gemini: { label: 'Gemini', home: 'https://gemini.google.com/', query: 'app' },
  perplexity: { label: 'Perplexity', home: 'https://www.perplexity.ai/', query: 'search?s=o' },
  google: { label: 'Google', home: 'https://www.google.com/', query: 'search' },
  github: { label: 'GitHub', home: 'https://github.com/', query: 'search?type=Repositories' },
} satisfies Record<Tool, { label: string; home: string; query: string }>

export function toolAction(tool: Tool, term: string) {
  const destination = destinations[tool]
  const url = new URL(destination.query, destination.home)
  url.searchParams.set('q', term)
  return { label: destination.label, url: url.href }
}
