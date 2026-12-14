import { waitUntil } from 'cloudflare:workers'

// 调用方必须先查当前发布权限。缓存身份来自不可变的版本或文件 ID。
export async function cachedObject(
  origin: string,
  kind: 'render' | 'media',
  id: string,
  load: () => Promise<Response>
) {
  const key = new Request(origin + '/_inkheron/' + kind + '/' + id)
  const cache = await caches.open('inkheron-v1')
  const existing = await cache.match(key)
  if (existing) return { response: existing, hit: true }
  const response = await load()
  response.headers.set('Cache-Control', 'public, max-age=86400')
  waitUntil(
    cache
      .put(key, response.clone())
      .catch(error => console.warn('Cache write failed', error))
  )
  return { response, hit: false }
}
