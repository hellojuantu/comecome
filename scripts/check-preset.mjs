import assert from 'node:assert/strict'
import { mergeSettings } from '../src/domain/settings-merge.ts'

const factory = {
  theme: 'MoonWhite',
  locale: 'auto',
  catalogSource: 'language',
  openInNewTab: true,
  showBanner: true,
  iconStyle: 'Plain',
  siteStyle: 'auto',
}

const empty = mergeSettings(factory, undefined)
assert.deepEqual(empty, factory)
empty.theme = 'VastOcean'
assert.equal(factory.theme, 'MoonWhite')

const partial = mergeSettings(factory, { theme: 'EarlySpring' })
assert.equal(partial.theme, 'EarlySpring')

const updated = mergeSettings(factory, {
  ...factory, locale: 'en', catalogSource: 'global', openInNewTab: false, showBanner: false,
})
assert.equal(updated.locale, 'en')
assert.equal(updated.catalogSource, 'global')
assert.equal(mergeSettings(factory, { catalogSource: 'custom' }).catalogSource, 'custom')
assert.equal(mergeSettings(factory, { catalogSource: 'all' }).catalogSource, 'language')
assert.equal(mergeSettings(factory, { catalogSource: 'invalid' }).catalogSource, 'language')
assert.equal(updated.openInNewTab, false)
assert.equal(updated.showBanner, false)
assert.deepEqual(mergeSettings(factory, { locale: 'invalid', openInNewTab: 'false' }), factory)
assert.deepEqual(mergeSettings(factory, []), factory)

console.log('preset merge check passed')
