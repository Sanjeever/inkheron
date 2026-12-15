import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequestUrl } from '@tanstack/react-start/server'
import type { Locale } from '../shared/content'
import { prefix, labels, sections } from '../shared/paths'
import { PublicSite } from '../site'
const loadSite = createServerFn({ method: 'GET' })
  .validator((value: { path: string; before?: string }) => {
    if (typeof value?.path !== 'string' || value.path.length > 3600)
      throw notFound()
    if (
      value.before !== undefined &&
      (typeof value.before !== 'string' ||
        (!/^\d{1,15}\.[a-f0-9-]{36}$/.test(value.before) &&
          !(
            /^\/(?:en\/|zh-CN\/)?(?:tags|series|~projects|~albums|~profile)(?:\/|$)/.test(
              value.path
            ) && /^p\d{1,5}$/.test(value.before)
          )))
    )
      throw notFound()
    return value
  })
  .handler(async ({ data: { path: data, before } }) => {
    const origin = getRequestUrl().origin
    const {
      readReaderSite,
      readPublic,
      listPublic,
      articleLinks,
      previousCursor,
    } = await import('../server/content')
    const group = /^\/(?:en\/|zh-CN\/)?(tags|series)(?:\/([a-f0-9]+))?$/.exec(
      data
    )
    const extension = /^\/(?:en\/|zh-CN\/)?~(projects|albums|profile)$/.exec(
      data
    )
    if (
      !group &&
      !extension &&
      !/^(?:\/(?:en|zh-CN))?(?:\/(?:archive|notes)?)?$/.test(data)
    ) {
      const result = await readPublic(data, origin)
      if (!result) return null
      if (result.redirect)
        throw redirect({
          href: encodeURI(result.redirect),
          statusCode: 308,
          headers: { 'Cache-Control': 'private, no-store' },
        })
      if (result.locked)
        return {
          site: result.site,
          article: null,
          items: [],
          path: data,
          lang: result.locked.lang,
          locked: result.locked.salt,
          origin,
        }
      const { site, article, items } = result
      if (!article) throw notFound()
      return {
        origin,
        site,
        article,
        adjacent: article.series_name
          ? await (
              await import('../server/groups')
            ).adjacent(article.locale, article.id, article.series_name)
          : undefined,
        items,
        lang: article.locale,
        path: data.slice(prefix(article.locale, site.locale).length),
      }
    }
    const requested: Locale | null =
      data.startsWith('/en/') || data === '/en'
        ? 'en'
        : data.startsWith('/zh-CN/') || data === '/zh-CN'
          ? 'zh-CN'
          : null
    const site = await readReaderSite(requested)
    if (!site) return null
    const lang = requested ?? site.locale
    const path = data.slice(prefix(lang, site.locale).length) || '/'
    if ((group || extension) && before && !before.startsWith('p'))
      throw notFound()
    if (extension) {
      const kind = extension[1] as keyof typeof sections
      if (!((site.extensions ?? 0) & sections[kind])) throw notFound()
      const n = before ? Number(before.slice(1)) : 0
      const rows = await (
        await import('../server/showcase')
      ).showcases(kind, lang, n * 20)
      return {
        origin,
        site,
        lang,
        path,
        article: null,
        items: await articleLinks(lang),
        group: { title: labels(lang)[kind] },
        showcase: rows.slice(0, 20),
        before,
        next: rows.length > 20 ? 'p' + (n + 1) : undefined,
      }
    }
    if (group) {
      const n = before ? Number(before.slice(1)) : 0
      if (!Number.isInteger(n)) throw notFound()
      const result = await (
        await import('../server/groups')
      ).groups(lang, group[1], group[2], n)
      if (result.posts && !result.posts.length) throw notFound()
      const title =
        result.name ??
        (group[1] === 'tags'
          ? lang === 'en'
            ? 'Tags'
            : '标签'
          : lang === 'en'
            ? 'Series'
            : '合集')
      return {
        origin,
        site,
        lang,
        path,
        article: null,
        items: await articleLinks(lang),
        group: { ...result, title },
        before,
        next: result.more ? 'p' + (n + 1) : undefined,
      }
    }
    if (['/', '/archive', '/notes'].includes(path)) {
      const kind = path === '/notes' ? 'note' : 'post'
      const [items, pages, previous] = await Promise.all([
        listPublic(lang, kind, 16, before),
        articleLinks(lang),
        before ? previousCursor(lang, kind, before) : undefined,
      ])
      const last = items[14]
      return {
        origin,
        site,
        lang,
        path,
        items: [...pages, ...items.slice(0, 15)],
        article: null,
        next: items.length > 15 ? last.published_at + '.' + last.id : undefined,
        previous,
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
    const { site, article, items, origin, lang } = data
    const canonical = new URL(
      article?.path ?? prefix(lang, site.locale) + data.path,
      origin
    )
    if (data.before) canonical.searchParams.set('before', data.before)
    return {
      site,
      lang,
      canonical: canonical.href,
      heading: data.group?.title,
      origin,
      hidden: !!data.locked || (!!article && article.visibility !== 'public'),
      article:
        article?.visibility === 'public'
          ? {
              title: article.title,
              description: article.description,
              visibility: article.visibility,
              content_id: article.content_id,
              image: article.cover
                ? origin + '/media/' + article.cover
                : undefined,
              published: new Date(article.published_at).toISOString(),
              modified: new Date(
                Math.max(article.modified_at, article.published_at)
              ).toISOString(),
              kind: article.kind,
            }
          : null,
      items: items.filter(item => item.content_id === article?.content_id),
    }
  },
  head: ({ loaderData: d }) => {
    if (!d || d.hidden)
      return {
        meta: [
          { title: d?.site.name ?? 'InkHeron' },
          { name: 'robots', content: 'noindex, nofollow' },
        ],
      }
    const a = d.article
    const title = a?.title
      ? a.title + ' · ' + d.site.name
      : d.heading
        ? d.heading + ' · ' + d.site.name
        : d.site.name
    return {
      links: [
        { rel: 'canonical', href: d.canonical },
        ...d.items.map(item => ({
          rel: 'alternate',
          hrefLang: item.locale,
          href: new URL(item.path, d.origin).href,
        })),
      ],
      meta: [
        { title },
        { property: 'og:title', content: a?.title || title },
        { property: 'og:url', content: d.canonical },
        { property: 'og:site_name', content: d.site.name },
        { property: 'og:type', content: a ? 'article' : 'website' },
        { property: 'og:locale', content: d.lang === 'en' ? 'en_US' : 'zh_CN' },
        {
          name: 'twitter:card',
          content: a?.image ? 'summary_large_image' : 'summary',
        },
        ...(a?.description
          ? [
              { name: 'description', content: a.description },
              { property: 'og:description', content: a.description },
            ]
          : []),
        ...(a?.image ? [{ property: 'og:image', content: a.image }] : []),
        ...(a
          ? [
              { property: 'article:published_time', content: a.published },
              { property: 'article:modified_time', content: a.modified },
            ]
          : []),
      ],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': !a
              ? 'CollectionPage'
              : a.kind === 'page'
                ? 'WebPage'
                : 'BlogPosting',
            name: title,
            headline: a?.title || undefined,
            description: a?.description || undefined,
            inLanguage: d.lang,
            url: d.canonical,
            author: { '@type': 'Person', name: d.site.author },
            datePublished: a?.published,
            dateModified: a?.modified,
            image: a?.image,
          }).replaceAll('<', '\\u003c'),
        },
      ],
    }
  },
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
