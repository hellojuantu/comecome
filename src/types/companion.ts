import type { Category } from './site'

export const companionPaths = {
  status: '/api/c2tab/status',
  catalog: '/api/c2tab/catalog',
  organize: '/api/c2tab/model/organize',
} as const

export const modelProviderHeader = 'x-c2tab-model-provider'

export const localModelProviders = ['ollama', 'openai'] as const
export type LocalModelProvider = typeof localModelProviders[number]

export function isLocalModelProvider(value: unknown): value is LocalModelProvider {
  const names: readonly unknown[] = localModelProviders
  return names.includes(value)
}

export interface SharedCatalogSnapshot {
  catalog: Category[] | null
  revision: string
}
