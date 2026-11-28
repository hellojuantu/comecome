export function failNextStorageWrite(page, key) {
  return page.evaluate((target) => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === target) {
        Storage.prototype.setItem = write
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
      return write.call(this, key, value)
    }
  }, key)
}
