import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { normalizeSettings } from '../src/domain/settings.ts'
import { stubDrive } from '../tests/browser/support/google-drive.mjs'
import { startTestCompanion } from '../tests/support/http-server.mjs'

async function connectedHome(page, origin) {
  await stubDrive(page.context(), { version: 2, data: null, settings: normalizeSettings(), syncWrites: {} })
  await page.route('**/api/drive/token', route => route.fulfill({
    json: { access_token: 'test-drive-token', expires_in: 3600 },
  }))
  await page.goto(`${origin}/setting`)
  await page.getByRole('button', { name: 'Connect Google Drive' }).click()
  await page.getByRole('button', { name: 'Disconnect Google Drive' }).waitFor()
  await page.goto(origin)
  await page.getByRole('button', { name: 'Synced', exact: true }).waitFor()
  await page.getByText('Daily bookmark', { exact: true }).waitFor()
}

async function preferences(page, origin) {
  await page.goto(`${origin}/setting`)
  await page.getByRole('button', { name: 'Copy prompt' }).waitFor()
}

const pages = new Map([
  ['public/img/index.png', { height: 840, open: connectedHome }],
  ['public/img/settings.png', { height: 690, open: preferences }],
])
const readme = await readFile('README.md', 'utf8')
const images = new Set(Array.from(readme.matchAll(/!\[[^\]]*\]\((public\/img\/[^\s)]+)\)/g), match => match[1]))
for (const image of images) {
  if (!pages.has(image))
    throw new Error(`Add a README capture for ${image} in scripts/readme-screenshots.mjs`)
}

for (const image of pages.keys()) {
  if (!images.has(image))
    throw new Error(`README.md no longer embeds ${image}. Restore its link or remove the retired capture.`)
}

const dir = await mkdtemp(join(tmpdir(), 'c2tab-readme-'))
let server
let browser
try {
  server = await startTestCompanion({ root: '/build', file: join(dir, 'catalog.sqlite') })
  browser = await chromium.launch({
    args: ['--disable-gpu', '--disable-skia-runtime-opts', '--font-render-hinting=none', '--force-color-profile=srgb'],
  })
  for (const image of images) {
    const capture = pages.get(image)
    const page = await browser.newPage({
      viewport: { width: 1200, height: capture.height },
      deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'UTC',
    })
    await page.clock.setFixedTime(new Date('2026-11-29T09:10:00Z'))
    await capture.open(page, server.origin)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, image => image.decode()))
    })
    const screenshot = await page.screenshot({ animations: 'disabled', fullPage: true })
    const current = await readFile(image).catch((error) => {
      if (error.code !== 'ENOENT')
        throw error
    })
    if (current?.equals(screenshot)) {
      console.log(`Verified ${image}`)
    }
    else if (process.argv[2] === 'update') {
      await writeFile(image, screenshot)
      console.log(`Updated ${image}`)
    }
    else {
      console.error(`Stale README screenshot: ${image}. Run npm run screenshots:update and commit the updated image.`)
      process.exitCode = 1
    }
    await page.close()
  }
}
finally {
  await browser?.close()
  await server?.close()
  await rm(dir, { recursive: true, force: true })
}
