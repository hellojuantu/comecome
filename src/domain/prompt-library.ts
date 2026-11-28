import type { PromptTemplate } from '@/types/prompt'

const variablePattern = /\{\{[ \t]*([^{}\s][^{}\r\n]*?)[ \t]*\}\}/g

export function promptVariables(body: string): string[] {
  return [...new Set(Array.from(body.matchAll(variablePattern), match => match[1]))]
}

export function renderPrompt(body: string, values: ReadonlyMap<string, string>): string {
  return body.replace(variablePattern, (placeholder: string, name: string) => values.get(name) || placeholder)
}

export function findPrompts(templates: PromptTemplate[], query: string, favoritesOnly: boolean) {
  const terms = query.toLowerCase().trim().split(/\s+/)
  return templates.filter((prompt) => {
    const text = [prompt.title, prompt.body, prompt.category].join(' ').toLowerCase()
    return (!favoritesOnly || prompt.favorite) && terms.every(term => text.includes(term))
  }).sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}
