import { z } from 'zod'
import { locale } from './content'
export const section = z.enum(['projects', 'albums', 'profile'])
export const showcase = z.object({
  id: z.uuid(),
  kind: section,
  locale,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000),
  image_id: z.uuid().nullable(),
  links: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        url: z.url({ protocol: /^https?$/ }).max(1024),
      })
    )
    .max(12),
  position: z.number().int().min(0).max(99999),
  visible: z.union([z.literal(0), z.literal(1)]),
})
export type Showcase = z.infer<typeof showcase>
