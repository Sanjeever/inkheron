import {
  createRootRouteWithContext,
  HeadContent,
  useMatches,
  useRouter,
  useTags,
  Asset,
  Scripts,
  Outlet,
} from '@tanstack/react-router'
import sheet from '../styles.css?url'
import readerSheet from '../styles/reader.css?url'
import mathSheet from 'katex/dist/katex.min.css?url'
import type { SiteData } from '../site'
import { siteIcon } from '../shared/paths'
function ReadingHead() {
  const tags = useTags()
  return tags
    .filter(tag => tag.tag !== 'link' || tag.attrs?.rel !== 'modulepreload')
    .map((tag, index) => <Asset key={index} {...tag} />)
}
const theme = `try{const t=localStorage.getItem('theme')||'system';document.documentElement.dataset.theme=t}catch{}`
export const Route = createRootRouteWithContext<{
  publication: { data: SiteData | null }
}>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'InkHeron' },
    ],
    links: [{ rel: 'stylesheet', href: sheet }],
  }),
  component: function Document() {
    const data = useRouter().options.context?.publication.data
    const reading = useMatches({
      select: matches =>
        matches.some(
          match => match.routeId === '/$' && match.status === 'success'
        ),
    })
    return (
      <html lang={data?.lang} suppressHydrationWarning>
        <head>
          <link
            rel='icon'
            href={data ? siteIcon(data.site.logo_id) : '/heron.svg'}
          />
          <script dangerouslySetInnerHTML={{ __html: theme }} />
          {reading ? <ReadingHead /> : <HeadContent />}
          {reading && <link rel='stylesheet' href={readerSheet} />}
          {data?.article?.html.includes('class="katex') && (
            <link rel='stylesheet' href={mathSheet} />
          )}
        </head>
        <body>
          <Outlet />
          <Scripts />
        </body>
      </html>
    )
  },
  notFoundComponent: () => (
    <main className='grid min-h-svh place-items-center px-6 py-17'>
      <a href='/'>404 · InkHeron</a>
    </main>
  ),
})
