import { z } from 'zod'
import { prefix } from './paths'

export const locale = z.enum(['zh-CN', 'en'])
export type Locale = z.infer<typeof locale>
const reserved = new Set([
  'admin',
  'api',
  'en',
  'zh-cn',
  'archive',
  'posts',
  'tags',
  'media',
  'assets',
])
export const siteProfile = z.object({
  name: z.string().trim().min(1).max(80),
  author: z.string().trim().min(1).max(80),
  locale,
  timezone: z
    .string()
    .max(80)
    .refine(v => v === 'UTC' || Intl.supportedValuesOf('timeZone').includes(v)),
})
export const flag = z.union([z.literal(0), z.literal(1)])
export const siteInfo = siteProfile.extend({
  show_attribution: flag,
  logo_id: z.uuid().nullable(),
  avatar_id: z.uuid().nullable(),
  bio: z.string().trim().max(280),
  footer: z.string().trim().max(160),
  navigation: z
    .array(
      z.union([
        z.object({ page_id: z.uuid(), hidden: z.boolean() }),
        z.object({
          label: z.string().trim().min(1).max(48),
          url: z.httpUrl().max(2048),
          location: z.enum(['header', 'footer']),
        }),
      ])
    )
    .max(256)
    .refine(items => {
      const pages = items.flatMap(item =>
        'page_id' in item ? [item.page_id] : []
      )
      return new Set(pages).size === pages.length
    }),
})
export type SiteInfo = z.infer<typeof siteInfo>
export type MenuItem = SiteInfo['navigation'][number]
export type MenuPage = { id: string; title: string; locale: Locale }
export type ReaderSite = SiteInfo & {
  has_tags: number
  has_translation: number
}
export const visibility = z.enum(['public', 'unlisted', 'private'])
export const draft = z.object({
  id: z.uuid(),
  content_id: z.uuid(),
  kind: z.enum(['post', 'page']),
  locale,
  title: z.string().max(220),
  slug: z.string().max(180),
  description: z.string().max(800),
  tags: z.string().max(400),
  draft_visibility: visibility,
  draft_publish_at: z.number().int().min(0).max(253402300799999).nullable(),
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
export type EntrySummary = Omit<Entry, 'markdown'> & {
  translated: number
}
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
    draft_visibility: 'public',
    draft_publish_at: null,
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
export function pathFor(
  d: Pick<Draft, 'slug' | 'title' | 'kind' | 'locale'>,
  base: Locale
) {
  const slug = slugify(d.slug || d.title)
  if (!slug || (d.kind === 'page' && reserved.has(slug))) return null
  const root = prefix(d.locale, base)
  return root + (d.kind === 'page' ? '/' : '/posts/') + slug
}
export const publish = z.object({
  version: z.number().int().positive(),
  visibility,
  published_at: z.number().int().min(0).max(253402300799999).optional(),
})
export type PublicItem = Pick<
  Entry,
  'id' | 'kind' | 'locale' | 'title' | 'content_id' | 'visibility'
> & {
  tags: string | null
  path: string
  published_at: number
}
export type Article = PublicItem & {
  tags: string
  description: string
  cover: string | null
}
