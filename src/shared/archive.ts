import { z } from 'zod'
import { draft, siteInfo, visibility } from './content'

const stamp = z.number().int().min(0).max(253402300799999)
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
export const catalog = z.object({
  format: z.literal('inkheron-1'),
  site: siteInfo,
  drafts: translation.array(),
  revisions: revision.array(),
  aliases: z.object({ path, translation_id: z.uuid() }).array(),
  media: archiveImage.array(),
})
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
  site: siteInfo,
  drafts: z.number().int().nonnegative(),
  revisions: z.number().int().nonnegative(),
  media: z.number().int().nonnegative(),
})
