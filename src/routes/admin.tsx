import { createFileRoute, lazyRouteComponent } from '@tanstack/react-router'
import { z } from 'zod'
import { AdminStartup } from '../admin-startup'
import adminSheet from '../styles/admin.css?url'

const search = z.object({
  tab: z
    .enum(['post', 'page', 'media', 'imports', 'trash', 'settings'])
    .optional()
    .catch(undefined),
  edit: z.uuid().optional().catch(undefined),
  section: z
    .enum(['site', 'account', 'images', 'navigation', 'data', 'advanced'])
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/admin')({
  validateSearch: search,
  head: () => ({
    links: [{ rel: 'stylesheet', href: adminSheet }],
    meta: [
      { title: 'InkHeron · Admin' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  // 后台在浏览器检查登录状态，服务端只渲染相同的初始界面。
  component: import.meta.env.SSR
    ? () => <AdminStartup lang='en' />
    : lazyRouteComponent(() => import('../admin'), 'Admin'),
})
