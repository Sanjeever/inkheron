import { describe, it, expect } from 'vitest'
import { makeDraft, pathFor, slugify } from '../src/shared/content'
import { render } from '../src/shared/markdown'
import { fromMarkdown } from '../src/client/files'
describe('publishing', () => {
  it('normalizes slugs, preserves Chinese and reserves system routes', () => {
    expect(slugify(' 冬日 · Notes ')).toBe('冬日-notes')
    const value = makeDraft('en', 'page')
    expect(pathFor({ ...value, slug: 'admin' }, 'en')).toBeNull()
    expect(pathFor({ ...value, slug: 'About' }, 'zh-CN')).toBe('/en/about')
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
