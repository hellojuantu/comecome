import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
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

export function readBackup(json: string, readSettings: (value: unknown) => Settings): Backup {
  const raw: unknown = JSON.parse(json)
  if (!isRecord(raw) || !isRecord(raw.settings) || ('version' in raw && raw.version !== 2))
    throw new Error('Invalid ComeCome backup')

  const data = (raw.version === 2 && raw.data === null) ? null : readSiteTree(raw.data)
  if (data === undefined)
    throw new Error('Invalid ComeCome backup')

  const savedSettings = raw.settings
  // Before version 2 the exported tree was the user's saved bookmark collection.
  const settings = readSettings(raw.version === 2 ? savedSettings : { ...savedSettings, catalogSource: 'custom' })
  if (raw.version === 2 && Object.entries(settings).some(([key, value]) => Object.hasOwn(savedSettings, key) && savedSettings[key] !== value))
    throw new Error('Invalid ComeCome backup settings')

  return { version: 2, data, settings }
}
