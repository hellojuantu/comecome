import type { PromptTemplate } from '@/types/prompt'

const prefix = 'c2tab.prompt.'
export function isPromptKey(key: string | null) {
  return key === null || key.startsWith(prefix)
}

function readPrompt(key: string): PromptTemplate | null {
  const raw = localStorage.getItem(key)
  if (raw === null)
    return null
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object' || !('title' in value) || typeof value.title !== 'string'
    || !('body' in value) || typeof value.body !== 'string' || !('category' in value)
    || typeof value.category !== 'string' || !('favorite' in value) || typeof value.favorite !== 'boolean')
    throw new Error('Invalid prompt record')

  return { id: key.slice(prefix.length), title: value.title, body: value.body, category: value.category, favorite: value.favorite }
}

export function loadPrompts(): PromptTemplate[] {
  const prompts: PromptTemplate[] = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (key && isPromptKey(key)) {
      const prompt = readPrompt(key)
      if (prompt)
        prompts.push(prompt)
    }
  }
  return prompts
}

function serialize(prompt: PromptTemplate | null) {
  if (!prompt)
    return null
  const { title, body, category, favorite } = prompt
  return JSON.stringify({ title, body, category, favorite })
}

function commitPrompt(id: string, before: PromptTemplate | null, after: PromptTemplate | null) {
  const key = prefix + id
  return navigator.locks.request(key, () => {
    if (serialize(readPrompt(key)) !== serialize(before))
      return false

    const record = serialize(after)
    if (record === null)
      localStorage.removeItem(key)
    else
      localStorage.setItem(key, record)
    return true
  })
}

export function savePrompt(prompt: PromptTemplate, original: PromptTemplate | null) {
  return commitPrompt(prompt.id, original, prompt)
}

export function deletePrompt(original: PromptTemplate) {
  return commitPrompt(original.id, original, null)
}
