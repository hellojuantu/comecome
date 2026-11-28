export const providers = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google'] as const
export type Provider = typeof providers[number]
const commands = [...providers, 'github', 'bookmarks'] as const
type Command = typeof commands[number]
type Tool = Exclude<Command, 'bookmarks'>

const actionNames = ['summarize', 'translate', 'compare'] as const
type ActionName = typeof actionNames[number]

type Intent = 'web' | 'code' | 'research' | 'bookmarks'
type Query =
  | { kind: 'text'; term: string; intent: Intent }
  | { kind: 'command'; command: Command; term: string }
  | { kind: 'choices'; marker: '@' | '/'; choices: { label: string; prefix: string }[] }
  | { kind: 'action'; name: ActionName; prompt: string; provider?: Provider }
  | { kind: 'invalidActionTarget' }

function asksForSavedBookmark(term: string) {
  if (/^my (?:saved|bookmarks?)\b|^(?:在?我的(?:书签|收藏)|我(?:保存|收藏)的)/i.test(term))
    return true

  const asksToFind = /^(?:(?:please|can you|could you|help me|i want to)\s+)*(?:find|show|open|search|look for|where(?:'s| is| are)|which of my)\b/i.test(term)
  if (asksToFind)
    return /\b(?:my (?:saved|bookmarks?|links?|sites?|tools?|pages?)|that (?:bookmark|site|tool|page|link)|i (?:saved|bookmarked|use))\b/i.test(term)

  const asksToFindInChinese = /^(?:请|麻烦|帮我|我想|能不能|你能|可以)*(?:找|查|搜|打开|显示)/.test(term)
  return asksToFindInChinese && /那个|那条|我的(?:书签|收藏)|我(?:之前|以前|曾经)?(?:保存|收藏)/.test(term)
}

function parseAction(value: string, provider?: Provider): Query {
  const name = value.slice(1).split(/\s+/, 1)[0].toLowerCase()
  const argument = value.slice(1 + name.length).trim()
  const action = actionNames.find(item => item === name)
  if (!action) {
    const actions = argument ? [] : actionNames.filter(item => item.startsWith(name))
    const prefix = provider ? `@${provider} ` : ''
    const choices = actions.map(name => ({ label: `/${name}`, prefix: `${prefix}/${name} ` }))
    return { kind: 'choices', marker: '/', choices }
  }

  let prompt = ''
  if (argument) {
    switch (action) {
      case 'summarize':
        prompt = `Summarize the following text:\n\n${argument}`
        break
      case 'compare':
        prompt = `Compare the following items and explain their key differences:\n\n${argument}`
        break
      case 'translate': {
        if (/^--to(?:\s|$)/i.test(argument)) {
          const target = /^--to\s+([^:\n]+):\s*([\s\S]+)$/i.exec(argument)
          if (target && target[1].trim() && target[2].trim())
            prompt = `Translate the following text into ${target[1].trim()}:\n\n${target[2].trim()}`
        }
        else {
          prompt = `Translate the following text into English:\n\n${argument}`
        }
        break
      }
    }
  }
  return { kind: 'action', name: action, provider, prompt }
}

export function parseLauncherQuery(value: string): Query {
  const term = value.trim()
  if (term.startsWith('@')) {
    const name = term.slice(1).split(/\s+/, 1)[0]
    const argument = term.slice(1 + name.length).trimStart()
    const command = commands.find(item => item === name.toLowerCase())
    if (command) {
      if (argument.startsWith('/')) {
        if (command === 'bookmarks' || command === 'github')
          return { kind: 'invalidActionTarget' }
        return parseAction(argument, command)
      }
      return { kind: 'command', command, term: argument }
    }
    const matches = argument ? [] : commands.filter(item => item.startsWith(name.toLowerCase()))
    const choices = matches.map(item => ({ label: `@${item}`, prefix: `@${item} ` }))
    return { kind: 'choices', marker: '@', choices }
  }

  if (term.startsWith('/'))
    return parseAction(term)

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
