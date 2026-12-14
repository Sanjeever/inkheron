import handler from '@tanstack/react-start/server-entry'
import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { auth, checkOrigin, HttpError, json, signedIn } from './server/auth'
import { manage, listPublic, readSite, searchPublic } from './server/content'
import { locale } from './shared/content'
import { prefix } from './shared/paths'

async function upload(request: Request, url: URL) {
  const owner = z.uuid().parse(url.searchParams.get('owner'))
  const name = z.string().max(255).parse(url.searchParams.get('name'))
  const mime = z
    .enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'])
    .parse(request.headers.get('Content-Type'))
  const size = Number(request.headers.get('Content-Length'))
  if (!size || size > 10 * 1024 * 1024 || !request.body)
    throw new HttpError(413, 'large')
  const id = crypto.randomUUID()
  await env.MEDIA.put(id, request.body)
  try {
    await env.DB.prepare(
      'insert into media(id,owner,name,mime,size,created_at) values(?,?,?,?,?,?)'
    )
      .bind(id, owner, name, mime, size, Date.now())
      .run()
  } catch (e) {
    await env.MEDIA.delete(id)
    throw e
  }
  return json({ url: '/media/' + id }, 201)
}
async function download(request: Request, id: string) {
  const file =
    await env.DB.prepare(`select m.mime,exists(select 1 from media_references ref join content_translations t on ref.revision_id=t.current_revision
    where ref.media_id=m.id and t.visibility in ('public','unlisted') and t.trashed_at is null and t.published_at<=?) as visible from media m where m.id=?`)
      .bind(Date.now(), id)
      .first<{ mime: string; visible: number }>()
  if (!file || (!file.visible && !(await signedIn(request))))
    throw new HttpError(404, 'missing')
  const object = await env.MEDIA.get(id)
  if (!object) throw new HttpError(404, 'missing')
  return new Response(object.body, {
    headers: {
      'Content-Type': file.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
const xml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
async function feed(url: URL) {
  const site = await readSite()
  if (!site) throw new HttpError(404, 'missing')
  const lang =
    url.pathname === '/feed-en.xml' || url.pathname.startsWith('/en/')
      ? 'en'
      : url.pathname.startsWith('/zh-CN/')
        ? 'zh-CN'
        : site.locale
  const root = url.origin + prefix(lang, site.locale) + '/'
  if (url.pathname === '/sitemap.xml') {
    const links = await Promise.all(
      (['zh-CN', 'en'] as const).map(async l => {
        const pages = await listPublic(l)
        return [prefix(l, site.locale) + '/', ...pages.map(p => p.path)]
      })
    )
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${links
        .flat()
        .map(
          path =>
            '<url><loc>' + xml(new URL(path, url.origin).href) + '</loc></url>'
        )
        .join('')}</urlset>`,
      {
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    )
  }
  const items = (await listPublic(lang))
    .filter(x => x.kind === 'post')
    .slice(0, 5)
  if (url.pathname.endsWith('/atom.xml')) {
    const body = items
      .map(item => {
        const address = xml(new URL(item.path, url.origin).href)
        return `<entry><id>${address}</id><link href="${address}"/><title>${xml(item.title)}</title><updated>${new Date(item.published_at).toISOString()}</updated><summary>${xml(item.description)}</summary></entry>`
      })
      .join('')
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>${root}</id><title>${xml(site.name)}</title><updated>${new Date(items[0]?.published_at ?? 0).toISOString()}</updated><author><name>${xml(site.author)}</name></author>${body}</feed>`,
      {
        headers: {
          'Content-Type': 'application/atom+xml; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    )
  }
  const body = items
    .map(
      x =>
        `<item><title>${xml(x.title)}</title><link>${url.origin + x.path}</link><guid>${url.origin + x.path}</guid><description>${xml(x.description)}</description><pubDate>${new Date(x.published_at).toUTCString()}</pubDate></item>`
    )
    .join('')
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xml(site.name)}</title><link>${root}</link><description>${xml(site.name)}</description>${body}</channel></rss>`,
    {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  )
}
export default {
  async fetch(request: Request) {
    const url = new URL(request.url)
    const path = url.pathname
    try {
      if (path.startsWith('/api/v1/')) {
        checkOrigin(request)
        const parts = path.slice(8).split('/')
        if (parts[0] === 'search' && request.method === 'GET')
          return json(
            await searchPublic(locale.parse(url.searchParams.get('locale')))
          )
        if (parts[0] === 'auth') return await auth(request, parts[1])
        if (!(await signedIn(request))) throw new HttpError(401, 'credentials')
        if (parts[0] === 'media' && request.method === 'POST')
          return await upload(request, url)
        return await manage(request, parts)
      }
      if (path.startsWith('/media/'))
        return await download(request, path.slice(7))
      if (
        /^\/(?:feed-en|sitemap|(?:(?:en|zh-CN)\/)?(?:atom|feed))\.xml$/.test(
          path
        )
      )
        return await feed(url)
      const response = await handler.fetch(request)
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('X-Content-Type-Options', 'nosniff')
      response.headers.set('X-Frame-Options', 'DENY')
      response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
      return response
    } catch (error) {
      if (error instanceof HttpError)
        return json({ error: error.message }, error.status)
      if (error instanceof z.ZodError || error instanceof SyntaxError)
        return json({ error: 'invalid' }, 400)
      console.error(
        error instanceof Error
          ? error.name + ': ' + error.message
          : 'Worker failure'
      )
      return json({ error: 'server' }, 500)
    }
  },
}
