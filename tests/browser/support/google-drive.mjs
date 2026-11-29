import { expect } from '@playwright/test'

export async function stubDrive(context, backup, shared) {
  const drive = shared ?? {
    backup: structuredClone(backup),
    fileId: 'private-backup',
    version: 1,
    modifiedDate: undefined,
    requests: 0,
    changeDuringDownload: false,
    uploads: [],
    putAttempts: [],
    uploadError: null,
  }
  context.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().startsWith('https://www.googleapis.com/upload/'))
      drive.putAttempts.push(request.headers()['if-match'])
  })
  await context.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { oauth2: { initTokenClient(options) {
      return { requestAccessToken() {
        window.driveConsent = { clientId: options.client_id, scope: options.scope, includeGranted: options.include_granted_scopes };
        options.callback(window.denyConsent ? { error: 'access_denied' } : { access_token: 'test-drive-token', expires_in: '3600' });
      } };
    } } } };`,
  }))
  await context.route('https://www.googleapis.com/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' }
    const respond = (status, json) => route.fulfill({ status, headers, json })
    if (method === 'OPTIONS')
      return route.fulfill({ status: 204, headers })
    drive.requests++
    expect(request.headers().authorization).toBe('Bearer test-drive-token')
    const fileId = drive.fileId
    const meta = { id: fileId, etag: `"v${drive.version}"`, modifiedDate: drive.modifiedDate }
    if (url.pathname === '/drive/v2/files' && method === 'GET') {
      expect(url.searchParams.get('spaces')).toBe('appDataFolder')
      return respond(200, { items: drive.backup ? [meta] : [] })
    }
    if (url.pathname === `/drive/v2/files/${fileId}` && method === 'GET') {
      if (url.searchParams.get('alt') !== 'media')
        return respond(200, meta)
      if (drive.changeDuringDownload)
        drive.version++
      return respond(request.headers()['if-match'] ? 412 : 200, drive.backup)
    }
    if (drive.uploadError)
      return respond(drive.uploadError, {})
    let next
    if (method === 'POST' && url.pathname === '/upload/drive/v2/files') {
      expect(url.searchParams.get('uploadType')).toBe('multipart')
      const boundary = request.headers()['content-type'].split('boundary=')[1]
      const parts = request.postData().split(`--${boundary}`).slice(1, -1).map(part => JSON.parse(part.split('\r\n\r\n')[1]))
      expect(parts[0]).toMatchObject({ title: 'c2tab-backup.json', parents: [{ id: 'appDataFolder' }] })
      next = parts[1]
    }
    else if (method === 'PUT' && url.pathname === `/upload/drive/v2/files/${fileId}`) {
      expect(url.searchParams.get('uploadType')).toBe('media')
      if (request.headers()['if-match'] !== meta.etag)
        return respond(412, {})
      next = request.postDataJSON()
    }
    else {
      throw new Error(`Unexpected Drive request: ${method} ${url.pathname}`)
    }
    drive.backup = next
    drive.version++
    drive.modifiedDate = new Date().toISOString()
    drive.uploads.push(method)
    return respond(200, { id: fileId, etag: `"v${drive.version}"`, modifiedDate: drive.modifiedDate })
  })
  return drive
}
