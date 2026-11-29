import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { normalizeSettings } from './settings.ts'
import { copySiteTree, createSiteIdAllocator, readSiteTree } from './site-tree.ts'

export interface Backup {
  version: 2
  data: Category[] | null
  settings: Settings
}

export function writeBackup(custom: Category[] | undefined, settings: Settings): string {
  return JSON.stringify(createBackupSnapshot(custom, settings))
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

function duplicateSyncRecords(catalog: Category[]): { id: number }[] {
  const seen = { category: new Set<number>(), group: new Set<number>(), site: new Set<number>() }
  const duplicates: { id: number }[] = []
  function check(ids: Set<number>, row: { id: number }) {
    if (ids.has(row.id))
      duplicates.push(row)
    ids.add(row.id)
  }
  for (const category of catalog) {
    check(seen.category, category)
    for (const group of category.groupList) {
      check(seen.group, group)
      for (const site of group.siteList)
        check(seen.site, site)
    }
  }
  return duplicates
}

export function readDriveSnapshot(json: string): Backup {
  const backup = readBackup(json)
  if (backup.data && duplicateSyncRecords(backup.data).length)
    throw new Error('Drive sync requires unique IDs for each kind of bookmark record')
  return backup
}

// Manual imports can repeat IDs. Assign each occurrence an identity when committing it to a synced catalog.
export function prepareSyncCatalog(catalog: Category[]): Category[] {
  if (!duplicateSyncRecords(catalog).length)
    return catalog
  const prepared = copySiteTree(catalog)
  const allocate = createSiteIdAllocator(prepared)
  for (const row of duplicateSyncRecords(prepared))
    row.id = allocate()
  return prepared
}

export function createBackupSnapshot(catalog: Category[] | undefined, settings: Settings): Backup {
  return { version: 2, data: catalog ?? null, settings }
}

export function serializeDriveSnapshot(backup: Backup): string {
  return JSON.stringify(backup, (_key, value: unknown) => {
    if (!isRecord(value))
      return value
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
  })
}
