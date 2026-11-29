import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

const { data } = JSON.parse(readFileSync(new URL('../../src/preset.json', import.meta.url)))
const groups = data.flatMap(category => category.groupList)
const aiGroup = groups.find(group => group.enName === 'AI')
const eligible = groups.filter(group => group !== aiGroup).flatMap(group => group.siteList)

for (const width of [390, 1280]) {
  test(`@ browses the entire directory and scrolls to the selected bookmark at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.route('https://www.google.com/complete/search?*', route => route.abort())
    await page.goto('/')
    const input = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
    await input.click()
    const menu = page.getByRole('listbox')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('status')).toBeHidden()

    await input.fill('@')
    const choices = menu.getByRole('option')
    await expect(choices).toHaveCount(eligible.length)
    for (const site of aiGroup.siteList)
      await expect(choices.getByText(site.enName ?? site.name, { exact: true })).toHaveCount(0)
    expect(await menu.evaluate(list => list.scrollHeight > list.clientHeight)).toBe(true)

    const last = eligible.at(-1)
    await input.press('ArrowUp')
    await expect(choices.last()).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => menu.evaluate(list => list.scrollTop)).toBeGreaterThan(0)
    await expect(choices.last()).toContainText(last.enName ?? last.name)
    await input.press('Enter')
    await expect(input).toHaveValue(`@${last.enName ?? last.name} `)

    await input.fill('@')
    await expect(choices.first()).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => menu.evaluate(list => list.scrollTop)).toBe(0)
    await input.fill('@chatgpt')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('status')).toHaveText('No matching bookmarks.')
    await input.fill('ChatGPT')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('status')).toBeHidden()
  })
}

test('personal AI research links remain available alongside every ranked match', async ({ page }) => {
  const sites = [
    { id: 1, name: 'My AI assistant', url: 'http://www.chatgpt.com' },
    { id: 2, name: 'Model card', url: 'https://huggingface.co/example/model' },
    { id: 3, name: 'Gemini guide', url: 'https://guides.example/gemini' },
    ...Array.from({ length: 10 }, (_, i) => ({ id: 4 + i, name: `Sources ${i}`, url: `https://sources.example/${i}` })),
    { id: 14, name: 'Sources', url: 'https://book.example/' },
  ]
  await page.goto('/')
  await writeBrowserState(page, {
    settings: JSON.stringify({ locale: 'en', catalogSource: 'custom' }),
    catalog: JSON.stringify([{ id: 1, name: 'Personal', groupList: [{ id: 6000, name: 'AI', siteList: sites }] }]),
  })
  await page.reload()
  const input = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  const options = page.getByRole('listbox').getByRole('option')
  await input.fill('@')
  await expect(options).toHaveCount(13)
  await expect(options.getByText('My AI assistant', { exact: true })).toHaveCount(0)
  await expect(options.getByText('Model card', { exact: true })).toHaveCount(1)
  await expect(options.getByText('Gemini guide', { exact: true })).toHaveCount(1)

  await input.fill('@sources')
  await expect(options).toHaveCount(11)
  await expect(options.first().getByText('Sources', { exact: true })).toBeVisible()
  await options.last().click()
  await expect(input).toHaveValue('@Sources 9 ')
})
