import type { Settings } from '../types/setting'
import type { Category } from '../types/site'
import { normalizeSettings, readSyncSettings } from './settings.ts'
import { copySiteTree, createSiteIdAllocator, readSiteTree } from './site-tree.ts'

export interface Backup {
  version: 2
  data: Category[] | null
  settings: Settings
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readBackupSettings(raw: unknown): Settings {
  if (!isRecord(raw))
    throw new Error('Invalid C2Tab backup settings')
  const settings = normalizeSettings(raw)
  if (Object.entries(settings).some(([key, value]) => Object.hasOwn(raw, key) && raw[key] !== value))
    throw new Error('Invalid C2Tab backup settings')
  return settings
}

export type BackupFormat = 'manual' | 'sync'

function decodeBackup(raw: unknown, format: BackupFormat): Backup {
  if (!isRecord(raw) || raw.version !== 2)
    throw new Error('Invalid C2Tab backup')
  return decodeBackupContents(raw.data, raw.settings, format)
}

export function readBackup(json: string): Backup {
  return decodeBackup(JSON.parse(json), 'manual')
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

export function decodeBackupCatalog(data: unknown): Category[] | null {
  const catalog = data === null ? null : readSiteTree(data)
  if (catalog === undefined)
    throw new Error('Invalid C2Tab backup catalog')
  return catalog
}

export function decodeBackupContents(data: unknown, settings: unknown, format: BackupFormat): Backup {
  const catalog = decodeBackupCatalog(data)
  if (format === 'sync' && catalog && duplicateSyncRecords(catalog).length)
    throw new Error('Drive sync requires unique IDs for each kind of bookmark record')
  return { version: 2, data: catalog, settings: format === 'sync' ? readSyncSettings(settings) : readBackupSettings(settings) }
}

export function readDriveSnapshot(json: string): Backup {
  return decodeBackup(JSON.parse(json), 'sync')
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
  return { backup: decodeBackup(raw, 'sync'), writes }
}

function backupV2Settings(settings: Settings, hasCatalog: boolean) {
  return { ...settings, catalogSource: hasCatalog ? 'custom' : 'global' }
}

export function writeStoredSettings(settings: Settings, hasCatalog: boolean): string {
  return JSON.stringify(backupV2Settings(settings, hasCatalog))
}

function backupV2(backup: Backup) {
  return { ...backup, settings: backupV2Settings(backup.settings, backup.data !== null) }
}

export function writeBackup(backup: Backup): string {
  return JSON.stringify(backupV2(backup))
}

export function writeDriveFile(backup: Backup, syncWrites: Record<string, string>): string {
  return JSON.stringify({ ...backupV2(backup), syncWrites })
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
  return JSON.stringify(backupV2(backup), (_key, value: unknown) => {
    if (!isRecord(value))
      return value
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
  })
}
