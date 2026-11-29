export const providers = ['chatgpt', 'claude', 'perplexity', 'google'] as const
export type Provider = typeof providers[number]
