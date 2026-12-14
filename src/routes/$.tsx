import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import type { Locale } from '../shared/content'
import { prefix } from '../shared/paths'
import { PublicSite } from '../site'
const loadSite = createServerFn({ method: 'GET' })
  .validator((value: { path: string; before?: string }) => {
    if (typeof value?.path !== 'string' || value.path.length > 1024)
      throw notFound()
    if (
      value.before !== undefined &&
      (typeof value.before !== 'string' ||
        !/^\d{1,15}\.[a-f0-9-]{36}$/.test(value.before))
    )
      throw notFound()
    return value
  })
  .handler(async ({ data: { path: data, before } }) => {
    const { readSite, readPublic, listPublic, articleLinks } =
      await import('../server/content')
    if (!/^(?:\/(?:en|zh-CN))?(?:\/(?:archive|notes)?)?$/.test(data)) {
      const result = await readPublic(data, getRequestUrl().origin)
      if (!result) return null
      const { site, article, items } = result
      if (!article) throw notFound()
      return {
        site,
        article,
        items,
        lang: article.locale,
        path: data.slice(prefix(article.locale, site.locale).length),
      }
    }
    const site = await readSite()
    if (!site) return null
    const lang: Locale =
      data.startsWith('/en/') || data === '/en'
        ? 'en'
        : data.startsWith('/zh-CN/') || data === '/zh-CN'
          ? 'zh-CN'
          : site.locale
    const path = data.slice(prefix(lang, site.locale).length) || '/'
    if (['/', '/archive', '/notes'].includes(path)) {
      const [items, pages] = await Promise.all([
        listPublic(lang, path === '/notes' ? 'note' : 'post', 16, before),
        articleLinks(lang),
      ])
      const last = items[14]
      return {
        site,
        lang,
        path,
        items: [...pages, ...items.slice(0, 15)],
        article: null,
        next: items.length > 15 ? last.published_at + '.' + last.id : undefined,
        before,
      }
    }
    throw notFound()
  })
export const Route = createFileRoute('/$')({
  validateSearch: (search: Record<string, unknown>) => ({
    before: typeof search.before === 'string' ? search.before : undefined,
  }),
  loaderDeps: ({ search }) => ({ before: search.before }),
  loader: async ({ params, deps, context }) => {
    const data = await loadSite({
      data: { path: '/' + (params._splat ?? ''), before: deps.before },
    })
    // 正文留在每次请求独立的路由上下文，避免再序列化进内联脚本。
    context.publication.data = data
    if (!data) return null
    const { site, article, items } = data
    return {
      site,
      article: article
        ? {
            title: article.title,
            description: article.description,
            visibility: article.visibility,
            content_id: article.content_id,
          }
        : null,
      items: items.filter(item => item.content_id === article?.content_id),
    }
  },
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
      ? d.items.map(item => ({
          rel: 'alternate',
          hrefLang: item.locale,
          href: item.path,
        }))
      : [],
  }),
  component: Publication,
})

function Publication() {
  const {
    publication: { data },
  } = Route.useRouteContext()
  const metadata = data?.article
    ? { ...data, article: { ...data.article, html: undefined } }
    : data
  return (
    <div id='publication' data-page={JSON.stringify(metadata)}>
      <PublicSite data={data} />
    </div>
  )
}
