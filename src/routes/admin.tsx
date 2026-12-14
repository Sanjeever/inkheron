import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Admin } from '../admin'

const search = z.object({
  tab: z
    .enum([
      'post',
      'note',
      'page',
      'media',
      'groups',
      'comments',
      'inbox',
      'traffic',
      'imports',
      'showcase',
      'trash',
      'settings',
    ])
    .optional()
    .catch(undefined),
  edit: z.uuid().optional().catch(undefined),
  section: z
    .enum(['site', 'account', 'tokens', 'images', 'backup'])
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/admin')({
  validateSearch: search,
  head: () => ({
    meta: [
      { title: 'InkHeron · Admin' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Admin,
})
