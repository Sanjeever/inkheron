import {
  createRootRoute,
  HeadContent,
  Scripts,
  Outlet,
} from '@tanstack/react-router'
import sheet from '../styles.css?url'
const theme = `try{const t=localStorage.getItem('theme')||'system';document.documentElement.dataset.theme=t}catch{}`
export const Route = createRootRoute({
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
  component: () => (
    <html suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
  notFoundComponent: () => (
    <main className='center'>
      <a href='/'>404 · InkHeron</a>
    </main>
  ),
})
