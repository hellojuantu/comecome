import type { Settings } from '../types/setting'

export function mergeSettings(factory: Settings, cached: Partial<Settings> | undefined): Settings {
  const merged: Settings = { ...factory }
  if (!cached)
    return merged
  for (const key of Object.keys(factory) as (keyof Settings)[]) {
    const value = cached[key]
    if (value)
      merged[key] = value
  }
  return merged
}
