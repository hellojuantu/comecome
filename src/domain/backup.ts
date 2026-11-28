import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { readSiteTree } from './site-tree'

export interface Backup {
  data: Category[]
  settings: Settings
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readBackup(json: string, readSettings: (value: unknown) => Settings): Backup {
  const backup: unknown = JSON.parse(json)
  if (!isRecord(backup) || !isRecord(backup.settings))
    throw new Error('Invalid ComeCome backup')

  const data = readSiteTree(backup.data)
  if (!data)
    throw new Error('Invalid ComeCome backup')

  return { data, settings: readSettings(backup.settings) }
}
