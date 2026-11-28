import { createServer } from 'node:http'
import { expect, test } from '@playwright/test'

test('a custom bookmark icon loads without sending the page address', async ({ page }) => {
  const referrers = []
  const icons = createServer((request, response) => {
    referrers.push(request.headers.referer ?? null)
    response.writeHead(200, { 'Content-Type': 'image/svg+xml' })
    response.end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>')
  })
  await new Promise(resolve => icons.listen(0, '127.0.0.1', resolve))
  try {
    const favicon = `http://127.0.0.1:${icons.address().port}/private.svg`
    await page.addInitScript((iconUrl) => {
      localStorage.setItem('settings', JSON.stringify({ catalogSource: 'custom' }))
      localStorage.setItem('cache', JSON.stringify([{
        id: 1,
        name: 'Personal',
        groupList: [{
          id: 2,
          name: 'Private',
          siteList: [{ id: 3, name: 'Private docs', url: 'https://docs.example/', favicon: iconUrl }],
        }],
      }]))
    }, favicon)
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Private docs' })).toBeVisible()
    await expect.poll(() => referrers).toEqual([null])
  }
  finally {
    await new Promise(resolve => icons.close(resolve))
  }
})
