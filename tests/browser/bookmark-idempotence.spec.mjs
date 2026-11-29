import { expect, test } from '@playwright/test'
import { readBrowserState, writeBrowserState } from './support/browser-state.mjs'

test('finding duplicates preserves groups, order, titles, tags and intentional copies', async ({ page }) => {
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
  await writeBrowserState(page, { catalog: JSON.stringify(archive) })
  const saved = async () => JSON.parse((await readBrowserState(page)).catalog)
  await page.goto('/setting/bookmarks/import')
  const preview = page.getByRole('button', { name: 'Find duplicates' })
  const apply = page.getByRole('button', { name: 'Apply changes' })

  await preview.click()
  await expect(page.getByRole('button', { name: 'Remove duplicate copies 1' })).toHaveCount(1)
  expect(await saved()).toEqual(archive)
  await apply.click()
  await expect(apply).toHaveCount(0)

  const organized = await saved()
  const expected = structuredClone(archive)
  expected[0].groupList[0].siteList.splice(1, 1)
  expect(organized).toEqual(expected)

  await page.reload()
  await preview.click()
  await expect(page.getByText('No exact duplicates in the same folder.')).toBeVisible()
  await expect(apply).toHaveCount(0)
  expect(await saved()).toEqual(organized)
})
