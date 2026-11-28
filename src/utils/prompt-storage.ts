import type { PromptTemplate } from '@/types/prompt'

const prefix = 'c2tab.prompt.'
export function isPromptKey(key: string | null) {
  return key === null || key.startsWith(prefix)
}

export function loadPrompts(): PromptTemplate[] {
  const prompts: PromptTemplate[] = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (!key || !isPromptKey(key))
      continue

    const raw = localStorage.getItem(key)
    if (raw === null)
      continue
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || !('title' in value) || typeof value.title !== 'string'
      || !('body' in value) || typeof value.body !== 'string' || !('category' in value)
      || typeof value.category !== 'string' || !('favorite' in value) || typeof value.favorite !== 'boolean')
      throw new Error('Invalid prompt record')

    prompts.push({ id: key.slice(prefix.length), title: value.title, body: value.body, category: value.category, favorite: value.favorite })
  }
  return prompts
}

export function savePrompt({ id, title, body, category, favorite }: PromptTemplate) {
  localStorage.setItem(prefix + id, JSON.stringify({ title, body, category, favorite }))
}

export function deletePrompt(id: string) {
  localStorage.removeItem(prefix + id)
}
