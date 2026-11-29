import assert from 'node:assert/strict'
import { providers } from '../src/types/launcher.ts'
import { appearanceChoices, catalogSourceChoices, iconChoices, languageChoices, normalizeSettings, themeChoices } from '../src/domain/settings.ts'

const factory = {
  theme: 'MoonWhite',
  locale: 'auto',
  defaultProvider: 'chatgpt',
  googleAutocomplete: false,
  catalogSource: 'global',
  iconStyle: 'Plain',
  siteStyle: 'auto',
}

const empty = normalizeSettings()
assert.deepEqual(empty, factory)
empty.theme = 'VastOcean'
assert.equal(normalizeSettings().theme, 'MoonWhite')

const partial = normalizeSettings({ theme: 'EarlySpring' })
assert.equal(partial.theme, 'EarlySpring')

const updated = normalizeSettings({
  ...factory, locale: 'en', catalogSource: 'custom', iconStyle: 'Vivid',
})
assert.equal(updated.locale, 'en')
assert.equal(updated.catalogSource, 'custom')
assert.equal(updated.iconStyle, 'Vivid')
assert.deepEqual(normalizeSettings([]), factory)
assert.deepEqual(normalizeSettings({ showBanner: false, openInNewTab: true }), factory)

for (const defaultProvider of providers)
  assert.equal(normalizeSettings({ defaultProvider }).defaultProvider, defaultProvider)
assert.equal(normalizeSettings({ defaultProvider: 'github' }).defaultProvider, factory.defaultProvider)
assert.equal(normalizeSettings({ googleAutocomplete: true }).googleAutocomplete, true)
assert.equal(normalizeSettings({ googleAutocomplete: 'true' }).googleAutocomplete, false)

const choices = {
  theme: themeChoices,
  iconStyle: iconChoices,
  siteStyle: appearanceChoices,
  locale: languageChoices,
  catalogSource: catalogSourceChoices,
}
for (const [key, items] of Object.entries(choices)) {
  const values = items.map(item => item.value)
  assert.equal(new Set(values).size, values.length, `${key} choices must be unique`)
  assert.ok(values.includes(factory[key]), `${key} default must be a listed choice`)
  assert.equal(normalizeSettings({ [key]: 'invalid' })[key], factory[key])
  for (const value of values)
    assert.equal(normalizeSettings({ [key]: value })[key], value)
}

console.log('settings check passed')
