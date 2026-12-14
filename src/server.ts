import handler from '@tanstack/react-start/server-entry'
import { download, manageMedia } from './server/media'
import { z } from 'zod'
import { auth, checkOrigin, HttpError, json, signedIn } from './server/auth'
import {
  manage,
  listPublic,
  readSite,
  searchPublic,
  sitemapPaths,
} from './server/content'
import { locale } from './shared/content'
import { prefix, sections } from './shared/paths'
import { unlock } from './server/reader'
import { backup } from './server/backup'
import { traffic } from './server/traffic'
import { importDrafts } from './server/imports'
import { manageShowcase } from './server/showcase'
import { authorize, tokens } from './server/tokens'
import { discussion, moderate } from './server/comments'
import { manageGroups } from './server/groups'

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
    const part = z.coerce
      .number()
      .int()
      .min(0)
      .max(10000)
      .parse(url.searchParams.get('part'))
    const { paths, parts } = await sitemapPaths(part, site.locale)
    const index = !part && parts > 1
    const element = index ? 'sitemap' : 'url'
    const wrapper = index ? 'sitemapindex' : 'urlset'
    const directory = [
      '/',
      '/tags',
      '/series',
      ...Object.entries(sections)
        .filter(([, flag]) => flag & (site.extensions ?? 0))
        .map(([key]) => '/~' + key),
    ]
    const links = index
      ? Array.from({ length: parts }, (_, i) => '/sitemap.xml?part=' + (i + 1))
      : [
          ...(part <= 1
            ? (['zh-CN', 'en'] as const).flatMap(l =>
                directory.map(p => prefix(l, site.locale) + p)
              )
            : []),
          ...paths,
        ]
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><${wrapper} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${links
        .map(
          path =>
            '<' +
            element +
            '><loc>' +
            xml(new URL(path, url.origin).href) +
            '</loc></' +
            element +
            '>'
        )
        .join('')}</${wrapper}>`,
      {
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    )
  }
  const items = await listPublic(lang, 'post', 5)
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
        const parts = path.slice(8).split('/')
        if (request.headers.has('Authorization')) {
          await authorize(request, parts)
          if (parts[0] === 'media') return await manageMedia(request, url)
          return await manage(request, parts)
        }
        checkOrigin(request)
        if (parts[0] === 'comments')
          return await discussion(request, url, parts[1])
        if (parts[0] === 'unlock' && request.method === 'POST')
          return await unlock(request)
        if (parts[0] === 'search' && request.method === 'GET')
          return json(
            await searchPublic(
              locale.parse(url.searchParams.get('locale')),
              url.searchParams.get('q') ?? ''
            )
          )
        if (parts[0] === 'auth') return await auth(request, parts[1])
        if (!(await signedIn(request))) throw new HttpError(401, 'credentials')
        if (parts[0] === 'sample' && request.method === 'DELETE') {
          const { clearSample } = await import('./server/sample/cleanup')
          return await clearSample()
        }
        if (parts[0] === 'showcase')
          return await manageShowcase(request, url, parts[1])
        if (parts[0] === 'imports') return await importDrafts(request)
        if (parts[0] === 'tokens') return await tokens(request, parts[1])
        if (parts[0] === 'traffic') return await traffic(request)
        if (parts[0] === 'moderation') return await moderate(request, url)
        if (parts[0] === 'backup') return await backup(request, url, parts)
        if (parts[0] === 'groups') return await manageGroups(request, url)
        if (parts[0] === 'media')
          return await manageMedia(request, url, parts[1])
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
