import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { MODEL_BOOKMARK_REQUEST_BYTES, modelBookmarkBatches, serializeModelBookmarkRequest } from '../src/domain/model-bookmark.ts'

const ordinary = Array.from({ length: 53 }, (_, id) => ({ id, title: `Item ${id}`, url: `https://example.org/${id}` }))
assert.deepEqual(modelBookmarkBatches([]), [])
assert.deepEqual(modelBookmarkBatches(ordinary), [
  { start: 0, end: 50, eligible: true },
  { start: 50, end: 53, eligible: true },
])

const boundary = ordinary.slice(0, 47).map(bookmark => ({
  ...bookmark,
  title: `字${'\u001B'.repeat(511)}`,
  url: bookmark.url.padEnd(8192, 'a'),
}))
const last = boundary[boundary.length - 1]
const extra = Buffer.byteLength(serializeModelBookmarkRequest(boundary)) - MODEL_BOOKMARK_REQUEST_BYTES
assert.ok(extra > 0 && extra < last.url.length - 'https://example.org/'.length)
last.url = last.url.slice(0, -extra)
assert.equal(Buffer.byteLength(serializeModelBookmarkRequest(boundary)), MODEL_BOOKMARK_REQUEST_BYTES)
assert.deepEqual(modelBookmarkBatches(boundary), [{ start: 0, end: 47, eligible: true }])

last.url += 'a'
assert.equal(Buffer.byteLength(serializeModelBookmarkRequest(boundary)), MODEL_BOOKMARK_REQUEST_BYTES + 1)
assert.deepEqual(modelBookmarkBatches(boundary), [
  { start: 0, end: 46, eligible: true },
  { start: 46, end: 47, eligible: true },
])

const invalid = { ...ordinary[0], title: 'a'.repeat(513) }
assert.deepEqual(modelBookmarkBatches([invalid, ordinary[1]]), [{ start: 0, end: 2, eligible: false }])

console.log('model bookmark request check passed')
