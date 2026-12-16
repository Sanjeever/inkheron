import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import type { MenuItem } from '../shared/content'

export const site = sqliteTable(
  'site',
  {
    id: integer().primaryKey(),
    name: text().notNull(),
    author: text().notNull(),
    locale: text().notNull(),
    timezone: text().notNull(),
    username: text().notNull(),
    credential: text().notNull(),
    credential_version: integer().notNull().default(1),
    recovery_digest: text(),
    post_pattern: text().notNull().default('/posts/{slug}'),
    logo_id: text().references(() => media.id),
    favicon_id: text().references(() => media.id),
    comments_enabled: integer().notNull().default(0),
    show_attribution: integer().notNull().default(1),
    avatar_id: text().references(() => media.id),
    bio: text().notNull().default(''),
    footer: text().notNull().default(''),
    navigation: text({ mode: 'json' })
      .$type<MenuItem[]>()
      .notNull()
      .default([]),
  },
  t => [check('single_site', sql`${t.id}=1`)]
)

export const challenges = sqliteTable('challenges', {
  id: text().primaryKey(),
  credential_version: integer().notNull().default(0),
  state: text().notNull(),
  expires: integer().notNull(),
})
export const sessions = sqliteTable('sessions', {
  digest: text().primaryKey(),
  device_id: text().notNull(),
  browser: text(),
  expires: integer().notNull(),
})
export const pendingDeletes = sqliteTable('pending_media_deletes', {
  id: text().primaryKey(),
})
export const restoreStage = sqliteTable(
  'restore_stage',
  {
    batch: text().notNull(),
    kind: text().notNull(),
    id: text().notNull(),
    payload: text().notNull(),
  },
  t => [uniqueIndex('restore_item').on(t.batch, t.kind, t.id)]
)
export const contents = sqliteTable(
  'contents',
  {
    id: text().primaryKey(),
    kind: text().notNull(),
    created_at: integer().notNull(),
  },
  t => [index('content_kind').on(t.kind, t.id)]
)
export const translations = sqliteTable(
  'content_translations',
  {
    id: text().primaryKey(),
    content_id: text()
      .notNull()
      .references(() => contents.id),
    locale: text().notNull(),
    current_revision: text(),
    published_at: integer(),
    visibility: text().notNull().default('public'),
    password_listed: integer().notNull().default(0),
    reader_salt: text(),
    reader_digest: text(),
    path: text(),
    trashed_at: integer(),
    comments_open: integer().notNull().default(1),
    import_key: text().unique(),
  },
  t => [
    uniqueIndex('translation_language').on(t.content_id, t.locale),
    uniqueIndex('live_path').on(t.path),
    index('current_revision_lookup').on(t.current_revision),
    uniqueIndex('reader_salt_lookup').on(t.reader_salt),
    index('reader_listing')
      .on(t.locale, t.published_at, t.id)
      .where(
        sql`trashed_at is null and (visibility='public' or (visibility='password' and password_listed=1))`
      ),
    index('site_listing').on(
      t.locale,
      t.visibility,
      t.trashed_at,
      t.published_at,
      t.id
    ),
  ]
)
export const aliases = sqliteTable('path_history', {
  path: text().primaryKey(),
  translation_id: text()
    .notNull()
    .references(() => translations.id),
})
export const grants = sqliteTable(
  'reader_grants',
  {
    digest: text().notNull(),
    translation_id: text()
      .notNull()
      .references(() => translations.id),
    expires: integer().notNull(),
  },
  t => [
    uniqueIndex('reader_access').on(t.digest, t.translation_id),
    index('reader_expiry').on(t.expires),
  ]
)
export const drafts = sqliteTable('content_drafts', {
  id: text()
    .primaryKey()
    .references(() => translations.id),
  version: integer().notNull(),
  title: text().notNull(),
  slug: text().notNull(),
  description: text().notNull(),
  tags: text().notNull(),
  markdown: text().notNull(),
  draft_visibility: text().notNull(),
  draft_password_listed: integer().notNull(),
  draft_publish_at: integer(),
  updated_at: integer().notNull(),
})
export const comments = sqliteTable(
  'comments',
  {
    id: text().primaryKey(),
    translation_id: text()
      .notNull()
      .references(() => translations.id, { onDelete: 'cascade' }),
    parent_id: text(),
    name: text().notNull(),
    body: text().notNull(),
    author: integer().notNull(),
    state: text().notNull(),
    created_at: integer().notNull(),
    read_at: integer(),
  },
  t => [
    index('thread').on(t.translation_id, t.state, t.created_at),
    index('moderation').on(t.state, t.created_at),
    index('inbox').on(t.author, t.read_at, t.created_at),
  ]
)
export const revisions = sqliteTable(
  'content_revisions',
  {
    id: text().primaryKey(),
    translation_id: text()
      .notNull()
      .references(() => translations.id),
    version: integer().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    tags: text().notNull(),
    markdown: text().notNull(),
    created_at: integer().notNull(),
  },
  t => [
    uniqueIndex('snapshot').on(t.translation_id, t.version),
    index('archive_title').on(t.id, t.title),
  ]
)
export const renders = sqliteTable('content_renders', {
  id: text()
    .primaryKey()
    .references(() => revisions.id, { onDelete: 'cascade' }),
  html: text().notNull(),
})
export const revisionTags = sqliteTable(
  'revision_tags',
  {
    revision_id: text()
      .notNull()
      .references(() => revisions.id, { onDelete: 'cascade' }),
    name: text().notNull(),
  },
  t => [
    uniqueIndex('revision_tag').on(t.revision_id, t.name),
    index('tag_lookup').on(t.name, t.revision_id),
  ]
)
export const media = sqliteTable(
  'media',
  {
    id: text().primaryKey(),
    owner: text().references(() => translations.id, { onDelete: 'set null' }),
    name: text().notNull(),
    mime: text().notNull(),
    size: integer().notNull(),
    created_at: integer().notNull(),
  },
  t => [index('media_age').on(t.created_at)]
)
export const references = sqliteTable(
  'media_references',
  {
    revision_id: text()
      .notNull()
      .references(() => revisions.id, { onDelete: 'cascade' }),
    media_id: text()
      .notNull()
      .references(() => media.id),
  },
  t => [
    uniqueIndex('media_usage').on(t.media_id, t.revision_id),
    index('revision_images').on(t.revision_id),
  ]
)
