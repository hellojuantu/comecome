import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { normalizeSettings } from './settings.ts'
import { readSiteTree } from './site-tree.ts'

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

function duplicateSyncIds(data: Category[]) {
  const levels = [data, data.flatMap(category => category.groupList), data.flatMap(category => category.groupList.flatMap(group => group.siteList))]
  return levels.map((rows) => {
    const seen = new Set<number>()
    const duplicates = rows.filter((row) => {
      if (seen.has(row.id))
        return true
      seen.add(row.id)
      return false
    })
    return { seen, duplicates }
  })
}

export function readDriveSnapshot(json: string): Backup {
  const backup = readBackup(json)
  if (backup.data && duplicateSyncIds(backup.data).some(level => level.duplicates.length))
    throw new Error('Drive sync requires unique IDs for each kind of bookmark record')
  return backup
}

export function localDriveSnapshot(catalog: Category[] | undefined, settings: Settings): Backup {
  const data = catalog ? structuredClone(catalog) : null
  if (data) {
    // An imported file can reuse numeric IDs. Name each occurrence once before it joins Drive.
    for (const { duplicates, seen } of duplicateSyncIds(data)) {
      let id = Number.MAX_SAFE_INTEGER
      for (const record of duplicates) {
        while (seen.has(id))
          id--
        record.id = id--
      }
    }
  }
  return { version: 2, data, settings }
}
