import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { normalizeSettings } from './settings'
import { readSiteTree } from './site-tree'

export interface Backup {
  version: 2
  data: Category[] | null
  settings: Settings
}

export function writeBackup(custom: Category[] | undefined, settings: Settings): string {
  return JSON.stringify({ version: 2, data: custom ?? null, settings } satisfies Backup)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readBackup(json: string): Backup {
  const raw: unknown = JSON.parse(json)
  if (!isRecord(raw) || !isRecord(raw.settings) || raw.version !== 2)
    throw new Error('Invalid C2Tab backup')

  const data = raw.data === null ? null : readSiteTree(raw.data)
  if (data === undefined)
    throw new Error('Invalid C2Tab backup')

  const savedSettings = raw.settings
  const settings = normalizeSettings(savedSettings)
  if (Object.entries(settings).some(([key, value]) => Object.hasOwn(savedSettings, key) && savedSettings[key] !== value))
    throw new Error('Invalid C2Tab backup settings')

  return { version: 2, data, settings }
}
