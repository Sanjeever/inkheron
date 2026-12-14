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
import type { SiteData } from '../site'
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
    links: [
      { rel: 'stylesheet', href: sheet },
      { rel: 'icon', href: '/heron.svg' },
    ],
  }),
  component: function Document() {
    const lang = useRouter().options.context?.publication.data?.lang
    const reading = useMatches({
      select: matches =>
        matches.some(
          match => match.routeId === '/$' && match.status === 'success'
        ),
    })
    return (
      <html lang={lang} suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: theme }} />
          {reading ? <ReadingHead /> : <HeadContent />}
        </head>
        <body>
          <Outlet />
          <Scripts />
        </body>
      </html>
    )
  },
  notFoundComponent: () => (
    <main className='center'>
      <a href='/'>404 · InkHeron</a>
    </main>
  ),
})
