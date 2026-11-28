export async function holdWrite(page, key) {
  await page.evaluate(async (key) => {
    const acquired = Promise.withResolvers()
    const held = Promise.withResolvers()
    window.releaseTestWrite = held.resolve
    navigator.locks.request(key, () => {
      acquired.resolve()
      return held.promise
    })
    await acquired.promise
  }, key)
  return () => page.evaluate(() => window.releaseTestWrite())
}
