import { z } from 'zod'
import { draft, flag, siteInfo, visibility } from './content'

const stamp = z.number().int().min(0).max(253402300799999)
const count = z.number().int().min(0).max(5000000)
const features = z.strictObject({
  comments_enabled: flag,
  comments: count,
})
export const sections = ['comments'] as const
export const chunkSize = 20
export const chunk = z.object({
  offset: count,
  kind: z.literal('comments'),
  rows: z
    .array(
      z.object({
        id: z.uuid(),
        translation_id: z.uuid(),
        parent_id: z.uuid().nullable(),
        name: z.string().min(1).max(80),
        body: z.string().trim().min(1).max(2000),
        state: z.enum(['pending', 'approved', 'spam']),
        author: flag,
        created_at: stamp,
        read_at: stamp.nullable(),
      })
    )
    .min(1)
    .max(chunkSize),
})
const path = z
  .string()
  .max(512)
  .regex(/^\/[\p{L}\p{N}-]+(?:\/[\p{L}\p{N}-]+)*$/u)
const translation = z
  .object({
    id: z.uuid(),
    created_at: stamp,
    updated_at: stamp,
    version: z.number().int().positive(),
    current_revision: z.uuid().nullable(),
    published_at: stamp.nullable(),
    path: path.nullable(),
    visibility: visibility.or(z.literal('password')),
    password_listed: flag,
    trashed_at: stamp.nullable(),
    comments_open: flag,
    import_key: z.string().max(240).nullable(),
    reader_salt: z.uuid().nullable(),
    reader_digest: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable(),
  })
  .refine(
    t =>
      !!t.current_revision === !!t.path &&
      !!t.path === (t.published_at !== null) &&
      (t.visibility === 'password') === (!!t.reader_salt && !!t.reader_digest)
  )
const revision = z.object({
  id: z.uuid(),
  translation_id: z.uuid(),
  version: z.number().int().positive(),
  created_at: stamp,
})
export const archiveImage = z.object({
  id: z.uuid(),
  owner: z.uuid().nullable(),
  name: z.string().max(255),
  size: z.number().int().positive().max(10485760),
  mime: z.string(),
  created_at: stamp,
})
// 旧站的独立图标、路径规则与评论仍参与加密备份，供回退时使用。
const archiveSite = siteInfo.extend({
  post_pattern: z
    .string()
    .max(120)
    .regex(/^\/(?:[\p{L}\p{N}-]+\/|\{(?:year|month|day)\}\/)*\{slug\}$/u),
  favicon_id: z.uuid().nullable(),
})
const previousSite = archiveSite
  .omit({ avatar_id: true, bio: true, footer: true, navigation: true })
  .extend({ show_attribution: flag.default(1) })
  .strict()
  .transform(site => ({
    ...site,
    avatar_id: null,
    bio: '',
    footer: '',
    navigation: [],
  }))
const backupSite = archiveSite.or(previousSite)
export const catalog = z.object({
  format: z.literal('inkheron-1'),
  features,
  site: backupSite,
  drafts: translation.array(),
  revisions: revision.array(),
  aliases: z.object({ path, translation_id: z.uuid() }).array(),
  media: archiveImage.array(),
})
export const draftBackup = z
  .object({
    entry: draft.extend({
      draft_visibility: visibility.or(z.literal('password')),
      draft_password_listed: flag,
    }),
    meta: translation,
    aliases: path.array(),
  })
  .refine(
    row =>
      row.entry.id === row.meta.id && row.entry.version === row.meta.version
  )
export const revisionBackup = revision.extend({
  title: draft.shape.title,
  description: draft.shape.description,
  tags: draft.shape.tags,
  markdown: draft.shape.markdown,
})
export const restorePlan = z.object({
  features,
  site: backupSite,
  drafts: z.number().int().nonnegative(),
  revisions: z.number().int().nonnegative(),
  media: z.number().int().nonnegative(),
})
