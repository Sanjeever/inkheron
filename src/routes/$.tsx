import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import type { Locale } from '../shared/content'
import { prefix } from '../shared/paths'
import { PublicSite } from '../site'
const loadSite = createServerFn({ method: 'GET' })
  .validator((value: string) => {
    if (typeof value !== 'string' || value.length > 1024) throw notFound()
    return value
  })
  .handler(async ({ data }) => {
    const { readSite, readPublic, listPublic, articleLinks } =
      await import('../server/content')
    const site = await readSite()
    if (!site) return null
    const lang: Locale =
      data.startsWith('/en/') || data === '/en'
        ? 'en'
        : data.startsWith('/zh-CN/') || data === '/zh-CN'
          ? 'zh-CN'
          : site.locale
    const path = data.slice(prefix(lang, site.locale).length) || '/'
    if (['/', '/archive', '/notes'].includes(path))
      return { site, lang, path, items: await listPublic(lang), article: null }
    const article = await readPublic(data)
    if (!article) throw notFound()
    return {
      site,
      lang,
      path,
      items: await articleLinks(lang, article.content_id),
      article,
    }
  })
export const Route = createFileRoute('/$')({
  loader: ({ params }) => loadSite({ data: '/' + (params._splat ?? '') }),
  head: ({ loaderData: d }) => ({
    meta: [
      {
        title: d?.article
          ? d.article.title + ' · ' + d.site.name
          : (d?.site.name ?? 'InkHeron'),
      },
      ...(d?.article
        ? [
            { name: 'description', content: d.article.description },
            { property: 'og:title', content: d.article.title },
          ]
        : []),
      ...(d?.article?.visibility === 'unlisted'
        ? [{ name: 'robots', content: 'noindex' }]
        : []),
    ],
    links: d?.article
      ? d.items
          .filter(item => item.content_id === d.article.content_id)
          .map(item => ({
            rel: 'alternate',
            hrefLang: item.locale,
            href: item.path,
          }))
      : [],
  }),
  component: () => <PublicSite data={Route.useLoaderData()} />,
})
