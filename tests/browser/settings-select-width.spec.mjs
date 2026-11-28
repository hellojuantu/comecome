import { expect, test } from '@playwright/test'

test('preferences leave room for every native select option', async ({ page }) => {
  for (const width of [320, 390, 420, 721, 834, 1440]) {
    await page.setViewportSize({ width, height: 640 })
    await page.goto('/setting')
    const choices = page.getByRole('combobox')
    await expect(choices).toHaveCount(5)
    for (const select of await choices.all()) {
      const widths = await select.evaluate((element) => {
        const style = getComputedStyle(element)
        const context = document.createElement('canvas').getContext('2d')
        context.font = style.font
        const labels = [...element.options].map(option => context.measureText(option.text.trim()).width)
        return {
          widest: Math.max(...labels),
          available: element.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
        }
      })
      expect(widths.available, await select.getAttribute('aria-label')).toBeGreaterThanOrEqual(widths.widest)
    }
  }
})
