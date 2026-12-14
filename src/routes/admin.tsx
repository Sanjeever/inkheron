import { createFileRoute } from '@tanstack/react-router'
import { Admin } from '../admin'
export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [
      { title: 'InkHeron · Admin' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Admin,
})
