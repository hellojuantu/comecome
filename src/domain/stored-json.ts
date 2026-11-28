export function parseStoredJson<T>(raw: string | null): T | undefined {
  if (!raw)
    return undefined
  try {
    return JSON.parse(raw) as T
  }
  catch {
    return undefined
  }
}
