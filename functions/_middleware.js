import { mainlandSearchAttribute } from '../src/utils/types/search'

export async function onRequest({ request, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return next()

  // Request the full document even when the browser has a cached copy from another region.
  const headers = new Headers(request.headers)
  for (const name of ['if-none-match', 'if-modified-since', 'range', 'if-range'])
    headers.delete(name)
  const asset = await next(request, { headers })
  if (asset.status !== 200 || !asset.headers.get('Content-Type')?.startsWith('text/html'))
    return asset

  const response = new Response(asset.body, asset)
  response.headers.set('Cache-Control', 'private, no-store')
  for (const name of ['ETag', 'Last-Modified', 'Content-Length', 'Accept-Ranges'])
    response.headers.delete(name)
  if (!response.body || request.cf?.country !== 'CN')
    return response

  return new globalThis.HTMLRewriter().on('html', {
    element(html) {
      html.setAttribute(mainlandSearchAttribute, '')
    },
  }).transform(response)
}
