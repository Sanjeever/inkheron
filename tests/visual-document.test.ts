import { it, expect } from 'vitest'
import { render } from '../src/shared/markdown'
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
