import assert from 'node:assert/strict'
import { parseStoredJson } from '../src/domain/stored-json.ts'

assert.equal(parseStoredJson(null), undefined)
assert.equal(parseStoredJson(''), undefined)
assert.equal(parseStoredJson('{'), undefined)
assert.deepEqual(parseStoredJson('{"theme":"MoonWhite"}'), { theme: 'MoonWhite' })

console.log('stored json check passed')
