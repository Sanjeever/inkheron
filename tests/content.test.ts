import { describe, it, expect } from 'vitest'
import { makeDraft, pathFor, slugify } from '../src/shared/content'
import { render, excerptText } from '../src/shared/markdown'
import { fromMarkdown, toMarkdown } from '../src/client/files'
import { prepare } from '../src/client/import-files'
import {
  toSource,
  visualDocument,
  visualSchema,
} from '../src/client/visual-document'
import { samplePosts } from '../src/shared/samples'

it.each(['en', 'zh-CN'] as const)(
  'renders the complete %s sample with the publication renderer',
  locale => {
    const post = samplePosts[locale]
    const html = render(post.markdown)
    const doc = visualDocument(post.markdown)!
    doc.check()
    expect(render(toSource(doc))).toBe(html)
    expect(visualDocument(toSource(doc))?.eq(doc)).toBe(true)
    const types: string[] = []
    doc.descendants(node => {
      types.push(node.type.name)
    })
    expect(types).toEqual(
      expect.arrayContaining([
        'tip',
        'details',
        'summary',
        'math_inline',
        'math_block',
        'diagram',
        'table',
      ])
    )
    expect(types).not.toContain('source_block')
    expect(post.description.length).toBeGreaterThan(0)
    expect(post.tags.split(',')).toHaveLength(3)
    for (const tag of [
      'h2',
      'h3',
      'strong',
      'em',
      's',
      'a',
      'blockquote',
      'br',
      'ul',
      'ol',
      'li',
      'table',
      'hr',
      'details',
      'summary',
    ]) {
      expect(html).toMatch(new RegExp('<' + tag + '[ >]'))
    }
    expect(html).toContain('src="/rain-window.svg"')
    expect(html).toContain('width="640"')
    expect(html).toContain('class="captioned"')
    expect(html).toContain('class="tip"')
    expect(html).toContain('<code>radius</code>')
    expect(html).toContain('hljs-keyword')
    expect(html).toContain('language-mermaid')
    expect(html.match(/class="katex"/g)).toHaveLength(3)
    expect(html).toContain('class="katex-display"')
    expect(html).not.toContain('katex-error')
  }
)

it('preserves formatted cells, image captions and ordinary lists in visual mode', () => {
  const source =
    '## Week\n\n1. A\n2. B\n\n| **Area** | Day |\n| --- | --- |\n| A\\|B | ~~Monday~~ |\n\n![Day](/media/abc#width=420 "A <day>")'
  const doc = visualDocument(source)
  expect(doc).not.toBeNull()
  const html = render(toSource(doc!))
  expect(html).toBe(render(source))
  expect(html).toContain('src="/media/abc"')
  expect(html).toContain('width="420"')
  expect(html).toContain('<small>A &lt;day&gt;</small>')
})
it('separates inserted math from adjacent English words and formulas', () => {
  const math = visualSchema.nodes.math_inline.create({ source: 'x' })
  const doc = visualSchema.nodes.doc.create(
    null,
    visualSchema.nodes.paragraph.create(null, [
      visualSchema.text('Value'),
      math,
      math,
      visualSchema.text('cm'),
    ])
  )
  expect(toSource(doc)).toBe('Value $x$ $x$ cm')
  expect(render(toSource(doc)).match(/class="katex"/g)).toHaveLength(2)
})
it('isolates unknown extensions and keeps literal delimiters in code', () => {
  const raw = '::: custom title\n**untouched**\n:::'
  const source =
    'Before\n\n' + raw + '\n\nAfter `$x$`\n\n```js\nconst s = "$a$"\n```'
  const doc = visualDocument(source)!
  expect(doc.children.map(n => n.type.name)).toEqual([
    'paragraph',
    'source_block',
    'paragraph',
    'code_block',
  ])
  expect(doc.child(1).textContent).toBe(raw)
  expect(toSource(doc)).toBe(source)
})
it('keeps only a lossy block in source and leaves adjacent paragraphs editable', () => {
  const source = 'Before\n\nLine one\nLine two\n\nAfter'
  const doc = visualDocument(source)!
  expect(doc.children.map(n => n.type.name)).toEqual([
    'paragraph',
    'source_block',
    'paragraph',
  ])
  expect(toSource(doc)).toBe(source)
})
it('preserves nested containers, math and aligned cells', () => {
  const source =
    ':::: details A & B\n::: tip\nValue $x^2$\n:::\n::::\n\n| A | B | C |\n| :--- | :---: | ---: |\n| $x$ | 2 | 3 |'
  const doc = visualDocument(source)!
  doc.check()
  expect(render(toSource(doc))).toBe(render(source))
  expect(doc.lastChild!.firstChild!.children.map(n => n.attrs.align)).toEqual([
    'left',
    'center',
    'right',
  ])
})
it('pairs localized VitePress paths and preserves old URLs without publishing drafts', () => {
  const groups = new Map<string, string>()
  const picture = new File(['img'], 'lake.png', { type: 'image/png' })
  const assets = new Map([['docs/public/lake.png', picture]])
  const zh = prepare(
    'docs/posts/2025/03/04-lake.md',
    '# 湖\n\n![湖](/lake.png#width=320 "春天")',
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
  expect(zh.links[0].suffix).toBe('#width=320')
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
  expect(() => load('---\nvisibility: unknown\n---\nLetter')).toThrow()
  for (const access of ['private', 'unlisted'] as const) {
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
  it('keeps translated article addresses separate from reserved pages', () => {
    const post = { ...makeDraft('en'), title: 'Winter' }
    expect(pathFor(post, 'zh-CN')).toBe('/en/posts/winter')
    expect(pathFor({ ...post, kind: 'page', slug: 'admin' }, 'en')).toBeNull()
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
