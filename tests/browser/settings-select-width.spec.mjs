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

test.describe('touch preferences', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 820 } })

  test('preference controls keep a compact surface inside a full touch target', async ({ page }) => {
    await page.goto('/setting')
    const select = page.getByRole('combobox', { name: 'Theme palette' })
    await expect(select).toHaveCSS('font-size', '16px')
    const controls = [
      ...await page.getByRole('combobox').all(),
      ...await page.locator('.preference-actions button:visible').all(),
    ]
    for (const control of controls) {
      // A button inside the viewport can still be behind the fixed settings footer.
      await control.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const size = await control.evaluate((element) => {
        const box = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        const unpainted = style.backgroundClip === 'padding-box'
          ? Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth)
          : 0
        const x = box.x + box.width / 2
        return {
          fill: box.height - unpainted,
          target: box.height,
          edgesClickable: [box.top + 1, box.bottom - 1].every(y => element.contains(document.elementFromPoint(x, y))),
        }
      })
      const label = await control.getAttribute('aria-label') ?? await control.textContent()
      expect(size.fill, label).toBe(36)
      expect(size.target, label).toBeGreaterThanOrEqual(44)
      expect(size.edgesClickable, label).toBe(true)
    }
    await select.selectOption({ label: 'Vast Ocean' })
    await expect(select).toHaveValue('VastOcean')
  })
})
