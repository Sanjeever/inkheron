import { it, expect } from 'vitest'
import { catalog, restorePlan } from '../src/shared/archive'

it('requires complete backup settings and counts and strips credentials', () => {
  const data = {
    format: 'inkheron-1',
    features: { comments_enabled: 0, comments: 0 },
    site: {
      name: 'Site',
      author: 'Writer',
      timezone: 'UTC',
      locale: 'en',
      logo_id: null,
      favicon_id: null,
      post_pattern: '/posts/{slug}',
      show_attribution: 0,
      avatar_id: null,
      bio: '',
      footer: '',
      navigation: [],
      credential: 'sensitive',
    },
    drafts: [],
    aliases: [],
    revisions: [],
    media: [],
  }
  expect(JSON.stringify(catalog.parse(data))).not.toContain('sensitive')
  const legacy = {
    name: 'Site',
    author: 'Writer',
    timezone: 'UTC',
    locale: 'en',
    logo_id: null,
    favicon_id: null,
    post_pattern: '/posts/{slug}',
  }
  expect(catalog.parse({ ...data, site: legacy }).site).toEqual({
    ...legacy,
    show_attribution: 1,
    bio: '',
    footer: '',
    avatar_id: null,
    navigation: [],
  })
  expect(
    catalog.safeParse({ ...data, site: { ...data.site, show_attribution: 2 } })
      .success
  ).toBe(false)
  expect(catalog.safeParse({ ...data, features: undefined }).success).toBe(
    false
  )
  for (const field of ['logo_id', 'avatar_id', 'bio', 'footer', 'navigation'])
    expect(
      catalog.safeParse({
        ...data,
        site: { ...data.site, [field]: undefined },
      }).success
    ).toBe(false)
  const plan = {
    site: data.site,
    features: data.features,
    drafts: 0,
    revisions: 0,
    media: 0,
  }
  expect(restorePlan.safeParse(plan).success).toBe(true)
  expect(restorePlan.safeParse({ ...plan, media: undefined }).success).toBe(
    false
  )
  expect(catalog.safeParse({ ...data, format: 'inkheron-9' }).success).toBe(
    false
  )
})
it('distinguishes missing draft metadata from explicit nulls in backups', () => {
  const meta = {
    id: crypto.randomUUID(),
    created_at: 1,
    updated_at: 1,
    version: 1,
    current_revision: null,
    published_at: null,
    path: null,
    visibility: 'public',
    password_listed: 0,
    comments_open: 1,
    reader_salt: null,
    reader_digest: null,
    trashed_at: null,
    import_key: null,
  }
  const drafts = catalog.shape.drafts
  expect(drafts.parse([meta])).toEqual([meta])
  for (const key of Object.keys(meta))
    expect(drafts.safeParse([{ ...meta, [key]: undefined }]).success, key).toBe(
      false
    )
})
