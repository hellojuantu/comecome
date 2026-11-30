import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { searchBookmarks } from '../src/domain/bookmark-search.ts'

const group = {
  id: 2,
  name: '团队',
  enName: 'Team',
  siteList: [
    { id: 1, name: 'Release notes', url: 'https://example.org/release', tags: ['Vercel'] },
    { id: 2, name: 'Cloudflare Pages', url: 'https://pages.cloudflare.com/' },
    { id: 3, name: 'Vercel', url: 'https://vercel.com/' },
    { id: 4, name: 'Netlify', url: 'https://netlify.com/' },
    { id: 5, name: '接口文档', enName: 'API docs', url: 'https://WWW.EXAMPLE.ORG:443/docs/api?v=2', tags: ['上线清单', 'release checklist'] },
    { id: 6, name: 'ArXiv', url: 'https://arxiv.org/' },
    { id: 7, name: 'My preprints', url: 'https://example.org/preprints', tags: ['论文'] },
  ],
}
const category = { id: 1, name: '开发', enName: 'Development', groupList: [group] }
const duplicate = { ...group.siteList[2], id: 12, url: 'https://VERCEL.com:443' }
const catalog = [category, { id: 2, name: 'Second', groupList: [{ ...group, siteList: [duplicate] }] }]
const original = structuredClone(catalog)
function ids(query, locale = 'en') {
  return searchBookmarks(catalog, query, locale).map(({ site }) => site.id)
}

assert.deepEqual(ids('帮我找那个部署静态网站的工具', 'zh-CN'), [2, 3, 4])
assert.deepEqual(ids('find the tool for hosting a static website'), [2, 3, 4])
assert.deepEqual(ids('vErCeL'), [3, 1])
assert.deepEqual(ids('帮我找论文', 'zh-CN'), [7, 6])
assert.deepEqual(ids('Ｒｅｌｅａｓｅ　Ｃｈｅｃｋｌｉｓｔ'), [5])
assert.deepEqual(ids('上线清单', 'zh-CN'), [5])
assert.deepEqual(ids('https://WWW.EXAMPLE.org/docs/api?v=2'), [5])
assert.deepEqual(ids('接口文档', 'en'), [5])
assert.deepEqual(ids('API docs', 'zh-CN'), [5])
assert.deepEqual(ids('team'), [1, 2, 3, 4, 5, 6, 7])
assert.deepEqual(ids('开发', 'zh-CN'), [1, 2, 3, 4, 5, 6, 7])
assert.deepEqual(ids(''), [1, 2, 3, 4, 5, 6, 7])
for (const query of ['?!', 'help me find a tool', 'telescope', 'where is the quantum hosting tool'])
  assert.deepEqual(ids(query), [])
const hit = searchBookmarks(catalog, 'Vercel', 'en')[0]
assert.equal(hit.category, category)
assert.equal(hit.group, group)
assert.equal(hit.site, group.siteList[2])
assert.deepEqual(catalog, original)

const { data } = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
assert.ok(searchBookmarks(data, '部署静态网站', 'zh-CN').some(({ site }) => site.url === 'https://vercel.com/'))
console.log('bookmark search check passed')
