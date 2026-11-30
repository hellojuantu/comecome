import { providers } from '../types/launcher.ts'
import type { Provider } from '../types/launcher'

const actions = ['add', 'settings'] as const
type Action = typeof actions[number]

type Query =
  | { kind: 'text'; term: string }
  | { kind: 'bookmarks'; term: string }
  | { kind: 'actions'; names: Action[]; argument: string }
  | { kind: 'unknownAction' }

export function parseLauncherQuery(value: string): Query {
  const term = value.trim()
  if (term.startsWith('@'))
    return { kind: 'bookmarks', term: term.slice(1).trim() }
  if (term.startsWith('/')) {
    const name = term.slice(1).split(/\s+/, 1)[0].toLowerCase()
    const argument = term.slice(1 + name.length).trim()
    const names = actions.filter(action => argument ? (action === 'add' && name === action) : action.startsWith(name))
    return names.length ? { kind: 'actions', names, argument } : { kind: 'unknownAction' }
  }

  return { kind: 'text', term }
}

export const destinations = {
  chatgpt: { label: 'ChatGPT', home: 'https://chatgpt.com/', query: '' },
  claude: { label: 'Claude', home: 'https://claude.ai/', query: 'new' },
  perplexity: { label: 'Perplexity', home: 'https://www.perplexity.ai/', query: 'search?s=o' },
  google: { label: 'Google', home: 'https://www.google.com/', query: 'search' },
} satisfies Record<Provider, { label: string; home: string; query: string }>

export const providerOptions = providers.map(value => ({ value, label: destinations[value].label }))

export function destinationUrl(provider: Provider, term: string) {
  const destination = destinations[provider]
  const url = new URL(destination.query, destination.home)
  url.searchParams.set('q', term)
  return url.href
}
