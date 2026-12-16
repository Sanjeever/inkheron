import { describe, it, expect } from 'vitest'
import { makeDraft, pathFor, slugify, pattern } from '../src/shared/content'
import { render, excerptText } from '../src/shared/markdown'
import { fromMarkdown, toMarkdown } from '../src/client/files'
import { prepare } from '../src/client/import-files'
it('pairs localized VitePress paths and preserves old URLs without publishing drafts', () => {
  const groups = new Map<string, string>()
  const picture = new File(['img'], 'lake.png', { type: 'image/png' })
  const assets = new Map([['docs/public/lake.png', picture]])
  const zh = prepare(
    'docs/posts/2025/03/04-lake.md',
    '# 湖\n\n![湖](/lake.png)',
    'zh-CN',
    groups,
    assets
  )
  const en = prepare(
    'docs/en/posts/2025/03/04-lake.md',
    '# Lake\n\nWater',
    'zh-CN',
    groups,
    assets
  )
  expect(zh.entry.content_id).toBe(en.entry.content_id)
  expect(zh.links[0].file).toBe(picture)
  expect(zh.original_path).toBe('/posts/2025/03/04-lake')
  expect(en.original_path).toBe('/en/posts/2025/03/04-lake')
  expect(en.entry.locale).toBe('en')
  expect(en.entry.slug).toBe('04-lake')
  const root = prepare('posts/lake.md', '湖', 'zh-CN', groups, assets)
  const translation = prepare(
    'en/posts/lake.md',
    'Lake',
    'zh-CN',
    groups,
    assets
  )
  expect(translation.entry.content_id).toBe(root.entry.content_id)
  expect(translation.entry.locale).toBe('en')
  expect(translation.original_path).toBe('/en/posts/lake')
  expect(() =>
    prepare('docs/posts/drafts/private.md', 'Secret', 'en', groups, assets)
  ).toThrow('draft_folder')
})
it('flags embedded layouts but leaves code examples alone', () => {
  const check = (text: string) =>
    prepare('entry.md', text, 'en', new Map(), new Map()).hasHtml
  expect(
    check('<figure>\nA<br />B\n</figure>\n\n<style scoped>p{color:red}</style>')
  ).toBe(true)
  expect(check('Line<br/>break')).toBe(true)
  expect(check('<ProjectList />')).toBe(true)
  expect(check('```html\n<figure>\n```\n\n`<figure>`')).toBe(false)
})
it('keeps exported drafts and restricted imports out of public batch publishing', () => {
  const load = (source: string) =>
    prepare('letter.md', source, 'en', new Map(), new Map())
  const draft = {
    ...makeDraft('en'),
    title: 'Letter',
    markdown: 'Work in progress',
  }
  expect(load(toMarkdown(draft)).canPublish).toBe(false)
  const hidden = toMarkdown({
    ...draft,
    draft_visibility: 'password',
    draft_password_listed: 0,
  })
  expect(load(hidden).entry.draft_password_listed).toBe(0)
  expect(load('Letter').entry.draft_password_listed).toBe(1)
  expect(() => load('---\npassword_listed: 2\n---\nLetter')).toThrow()
  for (const access of ['private', 'password', 'unlisted'] as const) {
    const exported = toMarkdown({ ...draft, draft_visibility: access })
    expect(load(exported).entry.draft_visibility).toBe(access)
    expect(
      load('---\nvisibility: ' + access + '\n---\nLetter').canPublish
    ).toBe(false)
  }
  expect(load('---\ndraft: false\n---\nLetter').canPublish).toBe(true)
})
it('groups translations and rewrites image links outside code', () => {
  const groups = new Map<string, string>()
  const files = new Map([
    ['pic.png', new File(['x'], 'pic.png', { type: 'image/png' })],
  ])
  const a = prepare(
    'a.en.md',
    '---\ndate: 2020-01-02\ntags: books, ink\n---\n# A\n\n![one](pic.png)\n\n`![no](missing.png)`',
    'en',
    groups,
    files
  )
  const b = prepare('a.zh-CN.md', '# 文章\n正文', 'en', groups, files)
  expect(a.links).toHaveLength(1)
  expect(a.date).toBe(Date.UTC(2020, 0, 2))
  expect(a.entry.tags).toBe('books, ink')
  expect(b.entry.content_id).toBe(a.entry.content_id)
  expect(b.entry.locale).toBe('zh-CN')
  expect(() =>
    prepare('c.md', '![broken](missing.png)', 'en', groups, files)
  ).toThrow('missing_image')
})
import { guest } from '../src/shared/comments'
import { catalog, restorePlan } from '../src/shared/archive'
it('requires complete backup settings and counts and strips credentials', () => {
  const data = {
    format: 'inkheron-1',
    features: {
      comments_enabled: 0,
      comments: 0,
    },
    site: {
      name: 'Site',
      author: 'Writer',
      timezone: 'UTC',
      locale: 'en',
      post_pattern: '/posts/{slug}',
      logo_id: null,
      favicon_id: null,
      credential: 'sensitive',
    },
    drafts: [],
    aliases: [],
    revisions: [],
    media: [],
  }
  expect(JSON.stringify(catalog.parse(data))).not.toContain('sensitive')
  expect(catalog.parse(data).site.show_attribution).toBe(1)
  expect(
    catalog.safeParse({ ...data, site: { ...data.site, show_attribution: 2 } })
      .success
  ).toBe(false)
  expect(catalog.safeParse({ ...data, features: undefined }).success).toBe(
    false
  )
  for (const field of ['post_pattern', 'logo_id', 'favicon_id'])
    expect(
      catalog.safeParse({
        ...data,
        site: { ...data.site, [field]: undefined },
      }).success
    ).toBe(false)
  const plan = {
    site: catalog.parse(data).site,
    drafts: 0,
    revisions: 0,
    media: 0,
  }
  expect(restorePlan.safeParse(plan).success).toBe(false)
  expect(
    restorePlan.safeParse({ ...plan, features: data.features }).success
  ).toBe(true)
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
    trashed_at: null,
    reader_salt: null,
    reader_digest: null,
    comments_open: 0,
    import_key: null,
  }
  const drafts = catalog.shape.drafts
  expect(drafts.parse([meta])).toEqual([meta])
  for (const key of Object.keys(meta))
    expect(drafts.safeParse([{ ...meta, [key]: undefined }]).success, key).toBe(
      false
    )
})
it('rejects forged moderation fields and empty or oversized guest comments', () => {
  const ok = { name: 'Reader', body: 'Question', parent_id: null }
  expect(guest.parse(ok)).toEqual(ok)
  for (const patch of [
    { author: 1 },
    { state: 'approved' },
    { name: ' ' },
    { body: 'x'.repeat(2001) },
  ])
    expect(guest.safeParse({ ...ok, ...patch }).success).toBe(false)
})
describe('publishing', () => {
  it('keeps diagrams inert and renders GFM tables and highlighted Python', () => {
    const html = render(
      '~~~mermaid\ngraph TD\nA-->B\n<script>\n~~~\n\n|A|B|\n|---|---|\n|1|2|\n\n~~~python\ndef run(): pass\n~~~'
    )
    expect(html).toContain('language-mermaid')
    expect(html).not.toContain('<script>')
    expect(html).toContain('<td>2</td>')
    expect(html).toContain('hljs-keyword')
  })
  it('uses site time and reserves application routes in permalinks', () => {
    const post = { ...makeDraft('en'), title: 'Winter' }
    expect(
      pathFor(
        post,
        'zh-CN',
        '/blog/{year}/{month}/{day}/{slug}',
        Date.parse('2026-12-31T23:00Z'),
        'Asia/Shanghai'
      )
    ).toBe('/en/blog/2027/01/01/winter')
    for (const value of [
      '/admin/{slug}',
      '//other/{slug}',
      '/{slug}/x',
      '/../{slug}',
      '/posts/{bad}/{slug}',
    ])
      expect(pattern.safeParse(value).success).toBe(false)
  })
  it('presents readable search excerpts without formatting or link targets', () => {
    expect(
      excerptText(
        '## 章节\n\n**Read** [the journal](/) or use `pnpm dev`.\n\n![sample](/media/picture)',
        'journal'
      )
    ).toBe('章节 Read the journal or use pnpm dev.')
  })
  it('normalizes slugs, preserves Chinese and reserves system routes', () => {
    expect(slugify(' 冬日 · Notes ')).toBe('冬日-notes')
    const value = makeDraft('en', 'page')
    expect(pathFor({ ...value, slug: 'admin' }, 'en')).toBeNull()
    expect(pathFor({ ...value, slug: 'About' }, 'zh-CN')).toBe('/en/about')
  })
  it('keeps short Chinese matches in bounded excerpts without splitting emoji', () => {
    const excerpt = excerptText(
      '🌿'.repeat(90) + '渡船' + '江'.repeat(200),
      '渡船'
    )
    expect(excerpt).toBe('…' + '🌿'.repeat(45) + '渡船' + '江'.repeat(83) + '…')
  })
  it('imports VitePress frontmatter, summary and heading once', () => {
    const value = fromMarkdown(
      '---\r\ntitle: 雨\r\ntags: [随笔, 天气]\r\n---\r\n# 雨\r\n\r\n<!-- DESC SEP -->\r\n初夏\r\n<!-- DESC SEP -->\r\n\r\n正文'
    )
    expect(value).toMatchObject({
      title: '雨',
      description: '初夏',
      tags: '随笔, 天气',
      markdown: '正文',
    })
  })
  it('escapes inline HTML and block titles', () => {
    const html = render(
      '::: details <script>\n**ok**\n:::\n\n<iframe></iframe>'
    )
    expect(html).toContain('<strong>ok</strong>')
    expect(html).toContain('<summary>&lt;script&gt;</summary>')
    expect(html).not.toContain('<iframe>')
  })
  it('renders highlighted code, math and long Unicode content', () => {
    const html = render(
      [
        '```ts',
        'const a = 2',
        '```',
        '',
        '$$x^2$$',
        '',
        '无垠'.repeat(28000),
      ].join('\n')
    )
    expect(html).toContain('hljs-keyword')
    expect(html).toContain('katex')
    expect(html).toContain('无垠'.repeat(28000))
  })
})
