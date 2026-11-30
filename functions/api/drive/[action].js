const scope = 'https://www.googleapis.com/auth/drive.appdata'
const sessionName = '__Host-c2tab-drive'
const flowName = '__Host-c2tab-drive-flow'
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const sessionAge = 60 * 60 * 24 * 180
const flowAge = 600

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function decode64(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
}

function cookie(name, value, maxAge) {
  const sameSite = name === flowName ? 'Lax' : 'Strict'
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=${sameSite}; Max-Age=${maxAge}`
}

function response(status, body = null, cookies = [], location) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  if (location)
    headers.set('Location', location)
  if (body !== null)
    headers.set('Content-Type', 'application/json')
  for (const entry of cookies)
    headers.append('Set-Cookie', entry)
  return new Response(body === null ? null : JSON.stringify(body), { status, headers })
}

// Separate AAD prevents using a flow cookie as a session, or moving it to a different site.
async function seal(key, origin, name, data, maxAge) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const clear = encoder.encode(JSON.stringify({ data, expires: Date.now() + maxAge * 1000 }))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(origin + name) }, key, clear)
  return cookie(name, `${base64url(iv)}.${base64url(encrypted)}`, maxAge)
}

async function unseal(key, request, origin, name) {
  const entry = (request.headers.get('Cookie') || '').split(';').map(item => item.trim()).find(item => item.startsWith(`${name}=`))
  if (!entry)
    return null
  try {
    const [iv, ciphertext] = entry.slice(name.length + 1).split('.')
    const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode64(iv), additionalData: encoder.encode(origin + name) }, key, decode64(ciphertext))
    const { data, expires } = JSON.parse(decoder.decode(clear))
    return expires > Date.now() ? data : null
  }
  catch {
    return null
  }
}

class GrantError extends Error {}

function providerError(value) {
  return ['invalid_client', 'invalid_grant', 'invalid_request', 'redirect_uri_mismatch', 'access_denied',
    'invalid_scope', 'unauthorized_client', 'invalid_rapt', 'temporarily_unavailable', 'server_error'].includes(value)
    ? value
    : 'provider_error'
}

async function exchange(env, fields) {
  const result = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_DRIVE_CLIENT_ID,
      client_secret: env.GOOGLE_DRIVE_CLIENT_SECRET,
      ...fields,
    }).toString(),
    signal: AbortSignal.timeout(10000),
    redirect: 'manual',
  })
  if (result.status >= 300 && result.status < 400)
    throw new GrantError('unexpected_redirect')
  const data = await result.json()
  if (!result.ok) {
    if (data.error === 'invalid_grant')
      return null
    throw new GrantError(providerError(data.error))
  }
  if (typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0)
    throw new GrantError('invalid_token_response')
  if (data.scope !== undefined && data.scope !== scope)
    throw new GrantError('scope_mismatch')
  return data
}

export async function onRequest({ request, params, env }) {
  const url = new URL(request.url)
  const { origin } = url
  const { action } = params
  const callback = `${origin}/api/drive/callback`
  function finish(outcome, reason, cookies = [], path = '/setting') {
    const redirect = response(303, null, [cookie(flowName, '', 0), ...cookies], `${origin}${path}?drive=${outcome}`)
    if (reason)
      redirect.headers.set('X-C2Tab-Drive-Reason', reason)
    return redirect
  }

  if (!['connect', 'callback', 'token', 'disconnect'].includes(action))
    return response(404)
  const post = action === 'token' || action === 'disconnect'
  if (request.method !== (post ? 'POST' : 'GET'))
    return response(405)
  if (post && request.headers.get('Origin') !== origin)
    return response(403)
  if (action === 'disconnect')
    return response(204, null, [cookie(sessionName, '', 0), cookie(flowName, '', 0)])

  try {
    let bytes
    try {
      bytes = decode64(env.GOOGLE_DRIVE_COOKIE_KEY || '')
    }
    catch {
      throw new GrantError('configuration')
    }
    if (!env.GOOGLE_DRIVE_CLIENT_ID || !env.GOOGLE_DRIVE_CLIENT_SECRET || bytes.length !== 32)
      throw new GrantError('configuration')
    const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
    if (action === 'connect') {
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
      const state = base64url(crypto.getRandomValues(new Uint8Array(32)))
      const fromHome = url.searchParams.get('return') === 'home'
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
      auth.search = new URLSearchParams({
        client_id: env.GOOGLE_DRIVE_CLIENT_ID,
        redirect_uri: callback,
        response_type: 'code',
        scope,
        access_type: 'offline',
        include_granted_scopes: 'false',
        prompt: 'consent select_account',
        state,
        code_challenge: base64url(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))),
        code_challenge_method: 'S256',
      }).toString()
      return response(303, null, [await seal(key, origin, flowName, { state, verifier, fromHome }, flowAge)], auth.href)
    }
    if (action === 'callback') {
      const flow = await unseal(key, request, origin, flowName)
      if (!flow)
        return finish('error', 'missing_or_invalid_flow_cookie')
      if (flow.state !== url.searchParams.get('state'))
        return finish('error', 'state_mismatch')
      const rejected = url.searchParams.get('error')
      if (rejected)
        return finish(rejected === 'access_denied' ? 'denied' : 'error', providerError(rejected))
      const code = url.searchParams.get('code')
      if (!code)
        return finish('error', 'missing_code')
      const grant = await exchange(env, { grant_type: 'authorization_code', code, code_verifier: flow.verifier, redirect_uri: callback })
      if (!grant)
        return finish('error', 'invalid_grant')
      if (typeof grant.refresh_token !== 'string' || !grant.refresh_token)
        return finish('error', 'missing_refresh_token')
      const session = await seal(key, origin, sessionName, grant.refresh_token, sessionAge)
      return finish('connected', null, [session], flow.fromHome === true ? '/' : '/setting')
    }

    const refresh = await unseal(key, request, origin, sessionName)
    if (!refresh)
      return response(401)
    const grant = await exchange(env, { grant_type: 'refresh_token', refresh_token: refresh })
    if (!grant)
      return response(401, null, [cookie(sessionName, '', 0)])
    // Ordinary renewal must not recreate a cookie after a concurrent disconnect.
    const cookies = (grant.refresh_token && grant.refresh_token !== refresh)
      ? [await seal(key, origin, sessionName, grant.refresh_token, sessionAge)]
      : []
    return response(200, { access_token: grant.access_token, expires_in: grant.expires_in }, cookies)
  }
  catch (error) {
    return post ? response(503) : finish('error', error instanceof GrantError ? error.message : 'runtime_or_network')
  }
}
