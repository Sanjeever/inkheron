import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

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
    layout: text().notNull().default('index'),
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
  device_id: text(),
  browser: text(),
  expires: integer().notNull(),
})
export const pendingDeletes = sqliteTable('pending_media_deletes', {
  id: text().primaryKey(),
})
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
    path: text(),
    trashed_at: integer(),
  },
  t => [
    uniqueIndex('translation_language').on(t.content_id, t.locale),
    uniqueIndex('live_path').on(t.path),
    index('current_revision_lookup').on(t.current_revision),
    index('site_listing').on(
      t.locale,
      t.visibility,
      t.trashed_at,
      t.published_at,
      t.id
    ),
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
  updated_at: integer().notNull(),
})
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
  t => [uniqueIndex('snapshot').on(t.translation_id, t.version)]
)
export const renders = sqliteTable('content_renders', {
  id: text()
    .primaryKey()
    .references(() => revisions.id, { onDelete: 'cascade' }),
  html: text().notNull(),
})
export const media = sqliteTable(
  'media',
  {
    id: text().primaryKey(),
    owner: text()
      .notNull()
      .references(() => translations.id),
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
