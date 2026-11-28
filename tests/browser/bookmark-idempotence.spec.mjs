import { expect, test } from '@playwright/test'

test('local organization keeps intentionally filed copies and reaches a stable preview', async ({ page }) => {
  const spotify = { name: 'Spotify', url: 'https://open.spotify.com/', tags: ['favorite'] }
  const album = { name: 'My album', url: 'https://open.spotify.com/album/example', tags: ['listening'] }
  const archive = [{
    id: 1,
    name: 'Saved',
    groupList: [
      {
        id: 2,
        name: 'Personal',
        siteList: [
          { id: 3, ...spotify },
          { id: 4, ...spotify },
          { id: 5, ...album },
          { id: 6, ...album, name: 'My   album' },
          { id: 7, name: 'My playlist', url: 'https://open.spotify.com/playlist/example', tags: ['running'] },
        ],
      },
      { id: 8, name: 'Work', siteList: [{ id: 9, ...spotify }] },
    ],
  }]
  await page.goto('/')
  await page.evaluate(data => localStorage.setItem('cache', JSON.stringify(data)), archive)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('cache')))
  await page.goto('/tools/bookmarks')
  const preview = page.getByRole('button', { name: 'Preview local organization' })
  const apply = page.getByRole('button', { name: 'Apply to personal directory' })

  await preview.click()
  await expect(page.getByText('Remove exact copy', { exact: true })).toHaveCount(1)
  expect(await saved()).toEqual(archive)
  await apply.click()

  const organized = await saved()
  const [personal, work, music] = organized[0].groupList
  expect(personal.siteList).toEqual(archive[0].groupList[0].siteList.filter(site => [3, 5, 6].includes(site.id)))
  expect(work).toEqual(archive[0].groupList[1])
  expect(music).toMatchObject({ name: 'Music', siteList: [{ id: 7, tags: ['running', 'Music'] }] })

  await page.reload()
  await preview.click()
  await expect(page.getByRole('heading', { name: 'Changes to review (0)' })).toBeVisible()
  await expect(apply).toHaveCount(0)
  expect(await saved()).toEqual(organized)
})
