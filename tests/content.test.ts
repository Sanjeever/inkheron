import { describe, it, expect } from 'vitest'
import { makeDraft, pathFor, slugify } from '../src/shared/content'
import { render, excerptText } from '../src/shared/markdown'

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
