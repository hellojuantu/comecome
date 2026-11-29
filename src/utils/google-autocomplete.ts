function readSuggestions(payload: unknown, term: string): string[] {
  if (!Array.isArray(payload) || payload[0] !== term || !Array.isArray(payload[1]))
    return []

  const suggestions: string[] = []
  const seen = new Set([term.toLowerCase()])
  for (const value of payload[1].slice(0, 50)) {
    if (typeof value !== 'string' || value.length > 512)
      continue
    const text = value.trim()
    const key = text.toLowerCase()
    if (!text || seen.has(key))
      continue
    seen.add(key)
    suggestions.push(text)
    if (suggestions.length === 6)
      break
  }
  return suggestions
}

export function loadGoogleSuggestions(term: string, language: string, signal: AbortSignal): Promise<string[]> {
  const query = term.trim()
  if (!query || signal.aborted)
    return Promise.resolve([])

  const params = new URLSearchParams({ client: 'chrome', q: query, hl: language, callback: 'receiveSuggestions' })
  const src = `https://www.google.com/complete/search?${params.toString().replace(/&/g, '&amp;')}`
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.sandbox.add('allow-scripts')
  frame.srcdoc = `<script>function receiveSuggestions(data) { parent.postMessage(data, ${JSON.stringify(location.origin)}) }</script>
    <script referrerpolicy="no-referrer" src="${src}" onerror="receiveSuggestions(null)"></script>`

  return new Promise((resolve) => {
    const timeout = window.setTimeout(abort, 2500)
    function finish(suggestions: string[]) {
      window.clearTimeout(timeout)
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
      frame.remove()
      resolve(suggestions)
    }
    function abort() {
      finish([])
    }
    function receive(event: MessageEvent<unknown>) {
      if (event.source === frame.contentWindow && event.origin === 'null')
        finish(readSuggestions(event.data, query))
    }
    window.addEventListener('message', receive)
    signal.addEventListener('abort', abort)
    document.body.append(frame)
  })
}
