import { it, expect } from 'vitest'
import { makeDraft } from '../src/shared/content'
import { fromMarkdown, toMarkdown } from '../src/client/files'
import { prepare } from '../src/client/import-files'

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
