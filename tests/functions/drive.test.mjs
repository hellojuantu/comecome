import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import test from 'node:test'
import { onRequest } from '../../functions/api/drive/[action].js'

const origin = 'https://example.com'
const env = { GOOGLE_DRIVE_CLIENT_ID: 'example.apps.googleusercontent.com', GOOGLE_DRIVE_CLIENT_SECRET: 'secret', GOOGLE_DRIVE_COOKIE_KEY: randomBytes(32).toString('base64') }

function call(action, { cookie = '', query = '', method = 'GET', from = origin, config = env } = {}) {
  const request = new Request(`${origin}/api/drive/${action}${query}`, { method, headers: { Cookie: cookie, Origin: from } })
  return onRequest({ request, params: { action }, env: config })
}

function readCookie(response, name) {
  return response.headers.getSetCookie().find(entry => entry.startsWith(`${name}=`))?.split(';')[0]
}

test('offline code flow binds consent to this browser, renews the next day, and clears revoked access', async (t) => {
  const start = await call('connect')
  const auth = new URL(start.headers.get('Location'))
  const flow = readCookie(start, '__Host-c2tab-drive-flow')
  assert.equal(auth.origin, 'https://accounts.google.com')
  assert.equal(auth.searchParams.get('access_type'), 'offline')
  assert.equal(auth.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.appdata')
  assert.equal(auth.searchParams.get('redirect_uri'), `${origin}/api/drive/callback`)
  const state = auth.searchParams.get('state')
  const tokenUrl = 'https://oauth2.googleapis.com/token'
  let response = { access_token: 'first-access', expires_in: 3600, refresh_token: 'private-refresh' }
  const exchange = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, tokenUrl)
    assert.equal(options.redirect, 'manual')
    assert.equal(options.headers['Content-Type'], 'application/x-www-form-urlencoded')
    const form = new URLSearchParams(options.body)
    assert.equal(form.get('client_secret'), env.GOOGLE_DRIVE_CLIENT_SECRET)
    if (form.get('grant_type') === 'authorization_code') {
      assert.equal(form.get('code'), 'provider-code')
      assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), auth.searchParams.get('code_challenge'))
    }
    else {
      assert.equal(form.get('refresh_token'), 'private-refresh')
    }
    return Response.json(response, { status: response.error ? 400 : 200 })
  })

  const wrong = await call('callback', { cookie: flow, query: '?state=wrong&code=provider-code' })
  assert.match(wrong.headers.get('Location'), /drive=error$/)
  assert.equal(wrong.headers.get('X-C2Tab-Drive-Reason'), 'state_mismatch')
  const denied = await call('callback', { cookie: flow, query: `?state=${state}&error=access_denied` })
  assert.match(denied.headers.get('Location'), /drive=denied$/)
  assert.equal(exchange.mock.callCount(), 0)

  const callback = await call('callback', { cookie: flow, query: `?state=${state}&code=provider-code` })
  assert.match(callback.headers.get('Location'), /drive=connected$/)
  const session = readCookie(callback, '__Host-c2tab-drive')
  assert.ok(session)
  assert.ok(!session.includes('private-refresh'))
  assert.match(callback.headers.getSetCookie().at(-1), /HttpOnly; Secure; SameSite=Strict/)
  assert.match(callback.headers.getSetCookie()[0], /Max-Age=0/)

  t.mock.method(Date, 'now', () => new Date().getTime() + 24 * 60 * 60 * 1000)
  const expiredFlow = await call('callback', { cookie: flow, query: `?state=${state}&code=provider-code` })
  assert.match(expiredFlow.headers.get('Location'), /drive=error$/)
  assert.equal(expiredFlow.headers.get('X-C2Tab-Drive-Reason'), 'missing_or_invalid_flow_cookie')
  assert.equal((await call('token', { method: 'POST', cookie: session, from: 'https://other.example' })).status, 403)
  assert.equal((await call('token', { method: 'POST', cookie: `${session}X` })).status, 401)
  assert.equal(exchange.mock.callCount(), 1)

  response = { access_token: 'next-day-access', expires_in: 3600 }
  const renewed = await call('token', { method: 'POST', cookie: session })
  assert.deepEqual(await renewed.json(), response)
  assert.equal(renewed.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(renewed.headers.getSetCookie(), [])

  response = { error: 'temporarily_unavailable' }
  const temporary = await call('token', { method: 'POST', cookie: session })
  assert.equal(temporary.status, 503)
  assert.deepEqual(temporary.headers.getSetCookie(), [])

  response = { error: 'invalid_grant' }
  const revoked = await call('token', { method: 'POST', cookie: session })
  assert.equal(revoked.status, 401)
  assert.match(revoked.headers.get('Set-Cookie'), /Max-Age=0/)
})

test('disconnect removes this device’s cookies even when provider configuration is unavailable', async () => {
  const result = await call('disconnect', { method: 'POST', config: {} })
  assert.equal(result.status, 204)
  assert.equal(result.headers.getSetCookie().length, 2)
  assert.ok(result.headers.getSetCookie().every(entry => entry.endsWith('Max-Age=0')))
  assert.equal((await call('disconnect')).status, 405)
  assert.equal((await call('disconnect', { method: 'POST', from: 'https://other.example' })).status, 403)
  assert.equal((await call('token', { method: 'POST', config: {} })).status, 503)
})

test('successful Drive callbacks use only the destination recorded at authorization start', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    access_token: 'first-access', expires_in: 3600, refresh_token: 'private-refresh',
  }))

  for (const [query, path] of [['?return=home', '/'], ['', '/setting'], ['?return=https://other.example/', '/setting']]) {
    const start = await call('connect', { query })
    const google = new URL(start.headers.get('Location'))
    const state = google.searchParams.get('state')
    assert.equal(google.searchParams.get('redirect_uri'), `${origin}/api/drive/callback`)
    const result = await call('callback', {
      cookie: readCookie(start, '__Host-c2tab-drive-flow'),
      query: `?state=${state}&code=provider-code&return=home`,
    })
    assert.equal(result.headers.get('Location'), `${origin}${path}?drive=connected`)
  }
})
