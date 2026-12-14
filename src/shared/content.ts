import { z } from 'zod'
import { prefix } from './paths'

export const locale = z.enum(['zh-CN', 'en'])
export type Locale = z.infer<typeof locale>
export const siteInfo = z.object({
  name: z.string().trim().min(1).max(80),
  author: z.string().trim().min(1).max(80),
  locale,
  timezone: z
    .string()
    .max(80)
    .refine(v => v === 'UTC' || Intl.supportedValuesOf('timeZone').includes(v)),
  layout: z.enum(['index', 'list', 'journal']).default('index'),
})
export type SiteInfo = z.infer<typeof siteInfo>
export const draft = z.object({
  id: z.uuid(),
  content_id: z.uuid(),
  kind: z.enum(['post', 'note', 'page']),
  locale,
  title: z.string().max(220),
  slug: z.string().max(180),
  description: z.string().max(800),
  tags: z.string().max(400),
  markdown: z
    .string()
    .refine(v => new TextEncoder().encode(v).length <= 1_500_000),
  version: z.number().int().nonnegative(),
})
export type Draft = z.infer<typeof draft>
export type Entry = Draft & {
  updated_at: number
  path: string | null
  published_at: number | null
  visibility: string
  trashed_at: number | null
  published_version: number | null
}
export type EntrySummary = Omit<Entry, 'markdown'>
export function makeDraft(
  lang: Locale,
  kind: Draft['kind'] = 'post',
  parent?: string
): Draft {
  return {
    id: crypto.randomUUID(),
    content_id: parent ?? crypto.randomUUID(),
    locale: lang,
    kind,
    title: '',
    description: '',
    slug: '',
    tags: '',
    markdown: '',
    version: 0,
  }
}
export function slugify(value: string) {
  return value
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 160)
    .replace(/^-+|-+$/g, '')
}
export function pathFor(d: Draft, base: Locale) {
  const slug = slugify(d.slug || d.title) || (d.kind === 'note' ? d.id : '')
  if (
    !slug ||
    (d.kind === 'page' &&
      [
        'admin',
        'api',
        'en',
        'zh-cn',
        'archive',
        'notes',
        'posts',
        'tags',
        'media',
        'assets',
        'series',
      ].includes(slug))
  )
    return null
  return (
    prefix(d.locale, base) +
    (d.kind === 'page' ? '/' : '/' + d.kind + 's/') +
    slug
  )
}
export const publish = z.object({
  version: z.number().int().positive(),
  visibility: z.enum(['public', 'unlisted', 'private']),
  published_at: z.number().int().min(0).max(253402300799999).optional(),
})
export type PublicItem = Pick<
  Entry,
  'id' | 'kind' | 'locale' | 'title' | 'description' | 'tags' | 'content_id'
> & {
  cover?: string | null
  path: string
  published_at: number
}
