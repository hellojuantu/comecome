import { expect, test } from '@playwright/test'

test('preferences leave room for every native select option', async ({ page }) => {
  for (const width of [320, 390, 420, 721, 834, 1440]) {
    await page.setViewportSize({ width, height: 640 })
    await page.goto('/setting')
    const choices = page.getByRole('combobox')
    await expect(choices).toHaveCount(6)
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

test.describe('touch preferences', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('preference controls keep a compact surface inside a full touch target', async ({ page }) => {
    await page.goto('/setting')
    const select = page.getByRole('combobox', { name: 'Theme palette' })
    await expect(select).toHaveCSS('font-size', '16px')
    await expect(select).toHaveCSS('background-clip', 'padding-box')
    const size = await select.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        height: box.height,
        fillHeight: box.height - Number.parseFloat(style.borderTopWidth) - Number.parseFloat(style.borderBottomWidth),
        topClickable: document.elementFromPoint(box.x + box.width / 2, box.top + 1) === element,
        bottomClickable: document.elementFromPoint(box.x + box.width / 2, box.bottom - 1) === element,
      }
    })
    expect(size.height).toBeGreaterThanOrEqual(44)
    expect(size.fillHeight).toBe(36)
    expect(size.topClickable).toBe(true)
    expect(size.bottomClickable).toBe(true)
    const buttons = page.locator('.preference-actions button:visible')
    await expect(buttons).toHaveCount(4)
    for (const button of await buttons.all()) {
      await expect(button).toHaveCSS('background-clip', 'padding-box')
      await expect(button).toHaveCSS('border-top-width', '4px')
      await expect(button).toHaveCSS('border-bottom-width', '4px')
      expect((await button.boundingBox()).height).toBe(size.height)
    }
    await select.selectOption({ label: 'Vast Ocean' })
    await expect(select).toHaveValue('VastOcean')
  })
})
