const LOCAL_ICONS: Record<string, string> = {
  'clougence.com': '/site/clougence.com.svg',
  'jd.com': '/site/jd.com.svg',
  'taobao.com': '/site/taobao.com.svg',
  'pinduoduo.com': '/site/pinduoduo.com.svg',
}

export function siteHost(url: string): string | null {
  const trimmed = url.trim()
  if (!trimmed)
    return null

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const host = new URL(withProtocol).hostname.toLowerCase()
    return host.startsWith('www.') ? host.slice(4) : host
  }
  catch {
    return null
  }
}

function remoteIcons(host: string): string[] {
  const page = `https://${host}`
  return [
    `https://0x3.com/icon?host=${encodeURIComponent(host)}`,
    `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(page)}&size=64`,
  ]
}

export function faviconCandidates(url: string, custom?: string): string[] {
  const list: string[] = []
  const own = custom?.trim()
  if (own)
    list.push(own)

  const host = siteHost(url)
  if (!host)
    return list

  const local = LOCAL_ICONS[host]
  if (local && !list.includes(local))
    list.push(local)

  for (const remote of remoteIcons(host)) {
    if (!list.includes(remote))
      list.push(remote)
  }
  return list
}

export function getFaviconUrl(url: string): string {
  return faviconCandidates(url)[0] ?? ''
}
