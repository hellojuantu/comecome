import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { closeSync, openSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { readSiteTree } from '../src/domain/site-tree.ts'
import { InputError, catalogLimit, fields, label, list } from './contract.mjs'

function serialize(catalog) {
  if (catalog !== null) {
    if (!readSiteTree(catalog))
      throw new InputError('Invalid bookmark catalog.')
    for (const category of catalog) {
      fields(category, ['id', 'name', 'groupList'], ['enName'])
      for (const group of category.groupList) {
        fields(group, ['id', 'name', 'siteList'], ['enName'])
        for (const site of group.siteList) {
          fields(site, ['id', 'name', 'url'], ['enName', 'favicon', 'bgColor', 'region', 'tags'])
          if (site.tags !== undefined)
            list(site.tags, 0, 64).forEach(tag => label(tag, 128))
        }
      }
    }
  }
  const value = JSON.stringify(catalog)
  if (Buffer.byteLength(value) > catalogLimit)
    throw new InputError('Catalog exceeds the size limit.', 413)
  return value
}

export function openCatalog(file, { readOnly = false } = {}) {
  const path = resolve(file)
  if (!readOnly)
    closeSync(openSync(path, 'a', 0o600))
  const db = new DatabaseSync(path, { readOnly })
  try {
    db.exec('PRAGMA busy_timeout=3000')
    if (!readOnly) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS c2tab_catalog (
          id INTEGER PRIMARY KEY CHECK (id = 1), revision TEXT NOT NULL, body TEXT NOT NULL
        );
        INSERT OR IGNORE INTO c2tab_catalog VALUES (1, '0', 'null');
      `)
    }
    const select = db.prepare('SELECT revision, body FROM c2tab_catalog WHERE id = 1')
    return {
      read() {
        const { revision, body } = select.get()
        return { revision, catalog: JSON.parse(body) }
      },
      replace(catalog, previousRevision) {
        if (readOnly)
          throw new InputError('Read-only catalog.', 403)
        const body = serialize(catalog)
        const revision = randomUUID()
        const change = db.prepare('UPDATE c2tab_catalog SET revision = ?, body = ? WHERE id = 1 AND revision = ?')
        if (!change.run(revision, body, previousRevision).changes)
          throw new InputError('Catalog changed. Read it again before saving.', 412)
        return { revision, catalog }
      },
      close: () => db.close(),
    }
  }
  catch (error) {
    db.close()
    throw error
  }
}
