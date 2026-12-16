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
export const pattern = z
  .string()
  .trim()
  .max(120)
  .refine(value => {
    const parts = value.split('/')
    return (
      parts[0] === '' &&
      parts.at(-1) === '{slug}' &&
      parts
        .slice(1, -1)
        .every(
          part =>
            ['{year}', '{month}', '{day}'].includes(part) ||
            /^[\p{L}\p{N}-]+$/u.test(part)
        ) &&
      (parts[1] === 'posts' || !reserved.has(parts[1].toLowerCase()))
    )
  })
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
  post_pattern: pattern,
  logo_id: z.uuid().nullable(),
  favicon_id: z.uuid().nullable(),
  show_attribution: flag,
})
export type SiteInfo = z.infer<typeof siteInfo>
export type ReaderSite = SiteInfo & {
  has_tags: number
  has_translation: number
}
export const visibility = z.enum(['public', 'unlisted', 'private', 'password'])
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
  draft_password_listed: flag,
  draft_publish_at: z.number().int().min(0).max(253402300799999).nullable(),
  markdown: z
    .string()
    .refine(v => new TextEncoder().encode(v).length <= 1_500_000),
  version: z.number().int().nonnegative(),
})
export type Draft = z.infer<typeof draft>
export type Entry = Draft & {
  comments_open: number
  updated_at: number
  path: string | null
  published_at: number | null
  visibility: string
  password_listed: 0 | 1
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
    draft_password_listed: 1,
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
  base: Locale,
  template = '/posts/{slug}',
  time = 0,
  timezone = 'UTC'
) {
  const slug = slugify(d.slug || d.title)
  if (
    !slug ||
    ((d.kind === 'page' || (d.kind === 'post' && template === '/{slug}')) &&
      reserved.has(slug))
  )
    return null
  const root = prefix(d.locale, base)
  if (d.kind === 'page') return root + '/' + slug
  let path = template.replace('{slug}', slug)
  if (path.includes('{')) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(time)
    for (const part of parts)
      path = path.replaceAll('{' + part.type + '}', part.value)
  }
  return root + path
}
export const readerKey = z.object({
  salt: z.uuid(),
  proof: z.string().regex(/^[a-f0-9]{64}$/),
})
export const publish = z.object({
  version: z.number().int().positive(),
  visibility,
  reader_key: readerKey.optional(),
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
