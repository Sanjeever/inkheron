export function sourceFor(request: Request) {
  if (
    request.method !== 'GET' ||
    request.headers.get('DNT') === '1' ||
    request.headers.get('Sec-GPC') === '1'
  )
    return null
  const referer = request.headers.get('Referer')
  if (!referer || !URL.canParse(referer)) return 'direct'
  const ref = new URL(referer)
  if (ref.origin === new URL(request.url).origin) return 'internal'
  if (
    /(^|\.)(google|bing|duckduckgo|baidu)\.(com|cn|co\.uk)$/.test(ref.hostname)
  )
    return 'search'
  return 'external'
}
