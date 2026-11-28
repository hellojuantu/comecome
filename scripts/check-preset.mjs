import assert from 'node:assert/strict'
import { mergeSettings } from '../src/domain/settings-merge.ts'

const factory = {
  theme: 'MoonWhite',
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

const full = mergeSettings(factory, {
  theme: 'EndlessDesert',
  search: 'Baidu',
  iconStyle: 'Gray',
  siteStyle: 'dark',
})
assert.equal(full.search, 'Baidu')
assert.equal(full.siteStyle, 'dark')

console.log('preset merge check passed')
