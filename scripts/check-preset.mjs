import assert from 'node:assert/strict'
import { isLegacyCatalogSettings, mergeSettings } from '../src/domain/settings-merge.ts'

const factory = {
  theme: 'MoonWhite',
  locale: 'auto',
  catalogSource: 'language',
  autocomplete: true,
  openInNewTab: true,
  showBanner: true,
  search: 'Bing',
  iconStyle: 'Plain',
  siteStyle: 'auto',
}

const empty = mergeSettings(factory, undefined)
assert.deepEqual(empty, factory)
empty.theme = 'VastOcean'
assert.equal(factory.theme, 'MoonWhite')

const partial = mergeSettings(factory, { theme: 'EarlySpring' })
assert.equal(partial.theme, 'EarlySpring')
assert.equal(partial.search, 'Bing')
assert.equal(factory.search, 'Bing')

const legacy = {
  theme: 'EndlessDesert',
  search: 'Baidu',
  iconStyle: 'Gray',
  siteStyle: 'dark',
}
assert.equal(isLegacyCatalogSettings(legacy), true)
assert.equal(isLegacyCatalogSettings({ ...legacy, catalogSource: 'language' }), false)
assert.equal(isLegacyCatalogSettings({ ...legacy, catalogSource: 'invalid' }), false)
assert.equal(isLegacyCatalogSettings({ ...legacy, search: 0 }), false)
assert.equal(isLegacyCatalogSettings({ theme: 'EndlessDesert' }), false)

const full = mergeSettings(factory, legacy)
assert.equal(full.search, 'Baidu')
assert.equal(full.siteStyle, 'dark')

const updated = mergeSettings(factory, {
  ...full, locale: 'en', catalogSource: 'global', autocomplete: false, openInNewTab: false, showBanner: false,
})
assert.equal(updated.locale, 'en')
assert.equal(updated.catalogSource, 'global')
assert.equal(mergeSettings(factory, { catalogSource: 'custom' }).catalogSource, 'custom')
assert.equal(mergeSettings(factory, { catalogSource: 'all' }).catalogSource, 'custom')
assert.equal(mergeSettings(factory, { catalogSource: 'invalid' }).catalogSource, 'language')
assert.equal(updated.autocomplete, false)
assert.equal(updated.openInNewTab, false)
assert.equal(updated.showBanner, false)
assert.deepEqual(mergeSettings(factory, { locale: 'invalid', openInNewTab: 'false' }), factory)
assert.deepEqual(mergeSettings(factory, []), factory)

console.log('preset merge check passed')
