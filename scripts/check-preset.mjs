import assert from 'node:assert/strict'
import { mergeSettings } from '../src/domain/settings-merge.ts'

const factory = {
  theme: 'MoonWhite',
  locale: 'auto',
  catalogSource: 'language',
  autocomplete: true,
  openInNewTab: true,
  showBanner: true,
  search: 'auto',
  iconStyle: 'Plain',
  siteStyle: 'auto',
}

const empty = mergeSettings(factory, undefined)
assert.deepEqual(empty, factory)
empty.theme = 'VastOcean'
assert.equal(factory.theme, 'MoonWhite')

const partial = mergeSettings(factory, { theme: 'EarlySpring' })
assert.equal(partial.theme, 'EarlySpring')
assert.equal(partial.search, 'auto')
assert.equal(factory.search, 'auto')

const updated = mergeSettings(factory, {
  ...factory, search: 'Baidu', locale: 'en', catalogSource: 'global', autocomplete: false, openInNewTab: false, showBanner: false,
})
assert.equal(updated.search, 'Baidu')
assert.equal(updated.locale, 'en')
assert.equal(updated.catalogSource, 'global')
assert.equal(mergeSettings(factory, { catalogSource: 'custom' }).catalogSource, 'custom')
assert.equal(mergeSettings(factory, { catalogSource: 'all' }).catalogSource, 'language')
assert.equal(mergeSettings(factory, { catalogSource: 'invalid' }).catalogSource, 'language')
assert.equal(updated.autocomplete, false)
assert.equal(updated.openInNewTab, false)
assert.equal(updated.showBanner, false)
assert.deepEqual(mergeSettings(factory, { locale: 'invalid', openInNewTab: 'false' }), factory)
assert.deepEqual(mergeSettings(factory, []), factory)

console.log('preset merge check passed')
