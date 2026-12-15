import { describe, it, expect } from 'vitest'
import { makeDraft, pathFor, slugify, pattern } from '../src/shared/content'
import { render, excerptText } from '../src/shared/markdown'
import { fromMarkdown } from '../src/client/files'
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
import { showcase } from '../src/shared/showcase'
import { catalog, restorePlan } from '../src/shared/archive'
it('requires complete backup settings and counts and strips credentials', () => {
  const data = {
    format: 'inkheron-1',
    features: {
      comments_enabled: 0,
      analytics: 0,
      extensions: 0,
      comments: 0,
      daily_views: 0,
      showcases: 0,
    },
    site: {
      name: 'Site',
      author: 'Writer',
      timezone: 'UTC',
      locale: 'en',
      layout: 'index',
      post_pattern: '/posts/{slug}',
      credential: 'sensitive',
    },
    drafts: [],
    aliases: [],
    revisions: [],
    media: [],
    api_tokens: [{ digest: 'sensitive' }],
  }
  expect(JSON.stringify(catalog.parse(data))).not.toContain('sensitive')
  expect(catalog.safeParse({ ...data, features: undefined }).success).toBe(
    false
  )
  expect(
    catalog.safeParse({ ...data, site: { ...data.site, layout: undefined } })
      .success
  ).toBe(false)
  const plan = { site: data.site, drafts: 0, revisions: 0, media: 0 }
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
    trashed_at: null,
    reader_salt: null,
    reader_digest: null,
    comments_open: 0,
    import_key: null,
    series_name: null,
    position: null,
  }
  const drafts = catalog.shape.drafts
  expect(drafts.parse([meta])).toEqual([meta])
  for (const key of Object.keys(meta))
    expect(drafts.safeParse([{ ...meta, [key]: undefined }]).success, key).toBe(
      false
    )
  expect(drafts.safeParse([{ ...meta, position: 1 }]).success).toBe(false)
})
it('restricts social links to web URLs and covers to local media IDs', () => {
  const item = {
    id: crypto.randomUUID(),
    kind: 'albums',
    locale: 'en',
    title: 'Sky',
    description: '',
    visible: 1,
    position: 1,
    image_id: null,
    links: [],
  }
  expect(showcase.safeParse(item).success).toBe(true)
  expect(
    showcase.safeParse({ ...item, image_id: 'https://outside.test' }).success
  ).toBe(false)
  expect(
    showcase.safeParse({
      ...item,
      links: [{ name: 'Link', url: 'javascript:alert(1)' }],
    }).success
  ).toBe(false)
})
import { issue, permission } from '../src/shared/tokens'
it('denies management endpoints and ambiguous paths to bearer tokens', () => {
  const id = crypto.randomUUID()
  expect(permission('POST', ['posts', id, 'publish'])).toBe('publish')
  expect(permission('POST', ['media'])).toBe('media:upload')
  for (const path of [
    'backup',
    'tokens',
    'settings',
    'posts/batch',
    'posts/' + id + '/trash',
    'posts/' + id + '/publish/extra',
  ])
    expect(permission('POST', path.split('/'))).toBeNull()
  expect(issue.safeParse({ name: 'a', scopes: [], days: 1 }).success).toBe(
    false
  )
  expect(
    issue.safeParse({ name: 'a', scopes: ['publish'], days: 366 }).success
  ).toBe(false)
})
import { sourceFor } from '../src/shared/traffic'
it('honors privacy signals and never stores referrer URLs', () => {
  const ref = (headers: Record<string, string>) =>
    sourceFor(new Request('https://blog.test/posts/x', { headers }))
  expect(ref({ DNT: '1' })).toBeNull()
  expect(ref({ 'Sec-GPC': '1' })).toBeNull()
  expect(ref({ Referer: 'https://www.google.com/search?q=private' })).toBe(
    'search'
  )
  expect(ref({ Referer: 'https://visitor.test/?id=123' })).toBe('external')
  expect(ref({ Referer: 'https://blog.test/private' })).toBe('internal')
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
