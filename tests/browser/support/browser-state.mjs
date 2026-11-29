function browserState(page, patch) {
  return page.evaluate(async (patch) => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('c2tab', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('state')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction('state', patch === null ? 'readonly' : 'readwrite')
        const store = transaction.objectStore('state')
        const get = store.get('current')
        let next
        get.onsuccess = () => {
          next = { catalog: null, settings: null, ...get.result, ...patch }
          if (patch !== null)
            store.put(next, 'current')
        }
        transaction.oncomplete = () => resolve(next)
        transaction.onabort = () => reject(transaction.error)
      })
    }
    finally {
      db.close()
    }
  }, patch)
}

export function readBrowserState(page) {
  return browserState(page, null)
}

export function writeBrowserState(page, patch) {
  return browserState(page, patch)
}

export async function holdWrite(page) {
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('c2tab', 1)
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const transaction = db.transaction('state', 'readwrite')
    const finished = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve
      transaction.onabort = () => reject(transaction.error)
    }).finally(() => db.close())
    const acquired = Promise.withResolvers()
    const store = transaction.objectStore('state')
    let released = false
    window.releaseTestWrite = () => {
      released = true
      return finished.then(() => undefined)
    }
    const keepActive = () => {
      acquired.resolve()
      if (!released)
        store.get('current').onsuccess = keepActive
    }
    store.get('current').onsuccess = keepActive
    await acquired.promise
  })
  return () => page.evaluate(() => window.releaseTestWrite())
}

export async function watchWrites(page) {
  await page.evaluate(() => {
    const transaction = IDBDatabase.prototype.transaction
    window.testWriteCount = 0
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      const request = transaction.call(this, stores, mode, options)
      if (this.name === 'c2tab' && mode === 'readwrite')
        window.testWriteCount++
      return request
    }
  })
  return () => page.evaluate(() => window.testWriteCount)
}

export function failNextStorageWrite(page) {
  return page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key)
      if (this.name === 'state' && this.transaction.db.name === 'c2tab' && key === 'current') {
        IDBObjectStore.prototype.put = put
        request.addEventListener('success', () => this.transaction.abort(), { once: true })
      }
      return request
    }
  })
}
