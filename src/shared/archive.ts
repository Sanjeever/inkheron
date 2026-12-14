import { z } from 'zod'
import { draft, siteInfo, visibility } from './content'
import { showcase } from './showcase'
import { moderation, commentBody } from './comments'

const stamp = z.number().int().min(0).max(253402300799999)
const flag = z.union([z.literal(0), z.literal(1)])
const count = z.number().int().min(0).max(5000000)
const features = z.object({
  comments_enabled: flag,
  analytics: flag,
  extensions: z.number().int().min(0).max(7),
  comments: count,
  showcases: count,
  daily_views: count,
})
export const sections = ['comments', 'showcases', 'daily_views'] as const
export const chunkSize = 20
const part = { offset: count }
export const chunk = z.discriminatedUnion('kind', [
  z.object({
    ...part,
    kind: z.literal('comments'),
    rows: z
      .array(
        z.object({
          id: z.uuid(),
          translation_id: z.uuid(),
          parent_id: z.uuid().nullable(),
          name: z.string().min(1).max(80),
          body: commentBody,
          state: moderation,
          author: flag,
          created_at: stamp,
          read_at: stamp.nullable(),
        })
      )
      .min(1)
      .max(chunkSize),
  }),
  z.object({
    ...part,
    kind: z.literal('daily_views'),
    rows: z
      .array(
        z.object({
          day: z.iso.date(),
          translation_id: z.uuid(),
          source: z.enum(['direct', 'internal', 'external', 'search']),
          views: z.number().int().positive(),
        })
      )
      .min(1)
      .max(chunkSize),
  }),
  z.object({
    ...part,
    kind: z.literal('showcases'),
    rows: showcase.array().min(1).max(chunkSize),
  }),
])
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
    visibility,
    trashed_at: stamp.nullable(),
    comments_open: flag.default(1),
    import_key: z.string().max(240).nullable().default(null),
    suggested_at: stamp.nullable().default(null),
    series_name: z.string().min(1).max(100).nullable().default(null),
    position: z.number().int().min(0).max(999999).nullable().default(null),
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
export const catalog = z
  .object({
    format: z.enum(['inkheron-1', 'inkheron-2']),
    features: features.optional(),
    site: siteInfo,
    drafts: translation.array(),
    revisions: revision.array(),
    aliases: z.object({ path, translation_id: z.uuid() }).array(),
    media: archiveImage.array(),
  })
  .refine(c => (c.format === 'inkheron-2') === !!c.features)
export const draftBackup = z
  .object({ entry: draft, meta: translation, aliases: path.array() })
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
  features: features.optional(),
  site: siteInfo,
  drafts: z.number().int().nonnegative(),
  revisions: z.number().int().nonnegative(),
  media: z.number().int().nonnegative(),
})
