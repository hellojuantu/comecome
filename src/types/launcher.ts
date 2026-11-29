export const providers = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google'] as const
export type Provider = typeof providers[number]
