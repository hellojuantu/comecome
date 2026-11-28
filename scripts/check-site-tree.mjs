import assert from 'node:assert/strict'
import { addSite, deleteSite, ensureHttps, updateSite } from '../src/domain/site-tree.ts'

function sample() {
  return [{
    id: 1,
    name: '日常',
    groupList: [
      { id: 10, name: '社交', siteList: [{ id: 100, name: '微博', url: 'https://weibo.com/' }] },
      { id: 11, name: '资讯', siteList: [{ id: 110, name: '腾讯网', url: 'https://www.qq.com/' }] },
    ],
  }]
}

assert.equal(ensureHttps('jd.com'), 'https://jd.com')
assert.equal(ensureHttps('https://jd.com'), 'https://jd.com')
assert.equal(ensureHttps(undefined), '')

const added = sample()
addSite(added, 0, 1, { id: 111, name: '新浪', url: 'sina.com.cn', favicon: '' })
assert.equal(added[0].groupList[1].siteList.length, 2)
assert.equal(added[0].groupList[1].siteList[1].url, 'https://sina.com.cn')
assert.equal(added[0].groupList[0].siteList.length, 1)

const edited = sample()
updateSite(edited, 0, 0, 0, { id: 100, name: '微博', url: 'https://weibo.com/', bgColor: '#111111' })
updateSite(edited, 0, 1, 0, { id: 110, name: '腾讯', url: 'https://www.qq.com/' })
assert.equal(edited[0].groupList[0].siteList[0].bgColor, '#111111')
assert.equal(edited[0].groupList[0].siteList[0].name, '微博')
assert.equal(edited[0].groupList[1].siteList[0].name, '腾讯')

const removed = sample()
deleteSite(removed, 0, 1, 0)
assert.equal(removed[0].groupList[1].siteList.length, 0)
assert.equal(removed[0].groupList[0].siteList.length, 1)

console.log('site tree check passed')
