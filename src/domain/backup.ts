import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { normalizeSettings, readSyncSettings } from './settings.ts'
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

function readImportedSettings(raw: Record<string, unknown>): Settings {
  const settings = normalizeSettings(raw)
  if (Object.entries(settings).some(([key, value]) => Object.hasOwn(raw, key) && raw[key] !== value))
    throw new Error('Invalid C2Tab backup settings')
  return settings
}

function decodeBackup(raw: unknown, readSettings: (raw: Record<string, unknown>) => Settings): Backup {
  if (!isRecord(raw) || !isRecord(raw.settings) || raw.version !== 2)
    throw new Error('Invalid C2Tab backup')

  const data = raw.data === null ? null : readSiteTree(raw.data)
  if (data === undefined)
    throw new Error('Invalid C2Tab backup')

  return { version: 2, data, settings: readSettings(raw.settings) }
}

export function readBackup(json: string): Backup {
  return decodeBackup(JSON.parse(json), readImportedSettings)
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

export function decodeSyncSnapshot(raw: unknown): Backup {
  const backup = decodeBackup(raw, readSyncSettings)
  if (backup.data && duplicateSyncRecords(backup.data).length)
    throw new Error('Drive sync requires unique IDs for each kind of bookmark record')
  return backup
}

export function readDriveSnapshot(json: string): Backup {
  return decodeSyncSnapshot(JSON.parse(json))
}

export function readDriveFile(json: string) {
  const raw: unknown = JSON.parse(json)
  if (!isRecord(raw) || !isRecord(raw.syncWrites))
    throw new Error('Invalid Drive write history')
  const writes: Record<string, string> = Object.create(null)
  for (const [writer, stamp] of Object.entries(raw.syncWrites)) {
    if (!writer || typeof stamp !== 'string' || !stamp)
      throw new Error('Invalid Drive write history')
    writes[writer] = stamp
  }
  return { backup: decodeSyncSnapshot(raw), writes }
}

export function writeDriveFile(backup: Backup, syncWrites: Record<string, string>): string {
  return JSON.stringify({ ...backup, syncWrites })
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
