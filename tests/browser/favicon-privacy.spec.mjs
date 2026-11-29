import { expect, test } from '@playwright/test'
import { startTestServer } from '../support/http-server.mjs'
import { writeBrowserState } from './support/browser-state.mjs'

test('a custom bookmark icon keeps its place while loading and sends no page address', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const referrers = []
  const release = Promise.withResolvers()
  const icons = await startTestServer(async (request, response) => {
    referrers.push(request.headers.referer ?? null)
    await release.promise
    response.writeHead(200, { 'Content-Type': 'image/svg+xml' })
    response.end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>')
  })
  try {
    const favicon = `${icons.origin}/private.svg`
    await page.goto('/')
    await writeBrowserState(page, {
      settings: JSON.stringify({ catalogSource: 'custom' }),
      catalog: JSON.stringify([{
        id: 1,
        name: 'Personal',
        groupList: [{
          id: 2,
          name: 'Private',
          siteList: [{ id: 3, name: 'Private docs', url: 'https://docs.example/', favicon }],
        }],
      }]),
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    const bookmark = page.getByRole('link', { name: 'Private docs' })
    const placeholder = bookmark.locator('.site-icon-placeholder')
    const label = bookmark.locator('.site-name')
    const image = bookmark.locator('img')
    await expect(placeholder).toBeVisible()
    await expect(placeholder).toHaveCSS('border-radius', '50%')
    const sweep = () => placeholder.evaluate(icon => getComputedStyle(icon, '::after').animationName)
    expect(await sweep()).toContain('site-icon-sweep')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await sweep()).toBe('none')
    await expect(bookmark.locator('.site-initial')).toHaveCount(0)
    await expect(image).toHaveCSS('opacity', '0')
    const before = await label.boundingBox()
    await expect.poll(() => referrers).toEqual([null])
    release.resolve()
    await expect(placeholder).toHaveCount(0)
    await expect(image).toHaveCSS('opacity', '1')
    expect(await label.boundingBox()).toEqual(before)
  }
  finally {
    release.resolve()
    await icons.close()
  }
})
