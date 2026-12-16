import MarkdownIt from 'markdown-it'
import { container } from '@mdit/plugin-container'
import { extensions } from '../shared/markdown-extensions'
import { imageDisplay } from '../shared/images'
import { Schema, type Node } from 'prosemirror-model'
import {
  MarkdownParser,
  MarkdownSerializer,
  schema as common,
  defaultMarkdownParser,
  defaultMarkdownSerializer,
  type ParseSpec,
} from 'prosemirror-markdown'

const md = new MarkdownIt({ html: false }).use(extensions)
// 校验往返转换时比较公式源码，避免重复排版。
for (const type of ['math_inline', 'math_block'])
  md.renderer.rules[type] = (tokens, i) =>
    `<${type}>${md.utils.escapeHtml(tokens[i].content)}</${type}>`
md.use(container, { name: 'source', validate: (info: string) => !!info.trim() })
md.core.ruler.push('visual_blocks', state => {
  if (!state.env.visual) return
  const out = []
  let lines: string[] | undefined
  for (let i = 0; i < state.tokens.length; i++) {
    const token = state.tokens[i]
    if (token.type === 'container_source_open') {
      const [start, end] = token.map!
      lines ??= state.src.split('\n')
      const raw = new state.Token('source_block', 'pre', 0)
      raw.content = lines.slice(start, end + 1).join('\n')
      out.push(raw)
      // 跳过容器内的子树和闭合标记，避免原文与解析内容重复出现。
      while (state.tokens[i + 1]?.level > token.level) i++
      i++
      continue
    }
    if (token.type === 'fence' && token.info.trim() === 'mermaid')
      token.type = 'diagram'
    out.push(token)
    if (token.type === 'container_details_open') {
      const title = new state.Token('summary', 'summary', 0)
      title.content = token.info.trim().slice(7).trim()
      out.push(title)
    }
  }
  state.tokens = out
})
const alignment = (value: string) =>
  ['left', 'right', 'center'].includes(value) ? value : null
const cell: ParseSpec = {
  block: 'cell',
  getAttrs: token => ({
    align: alignment(String(token.attrGet('style')).split(':')[1]),
  }),
}
export function dividerFor(cell: Node) {
  switch (cell.attrs.align) {
    case 'left':
      return ':---'
    case 'right':
      return '---:'
    case 'center':
      return ':---:'
    default:
      return '---'
  }
}
const sourceAttrs = { source: {} }
export const visualSchema = new Schema({
  nodes: common.spec.nodes
    .update('heading', {
      ...common.nodes.heading.spec,
      content: '(text | image | math_inline)*',
    })
    .update('image', {
      ...common.nodes.image.spec,
      parseDOM: [
        {
          tag: 'img[src]',
          getAttrs(dom) {
            const src = dom.getAttribute('src')!
            if (!md.validateLink(src)) return false
            return {
              src,
              alt: dom.getAttribute('alt') ?? '',
              title: dom.getAttribute('title'),
            }
          },
        },
      ],
      toDOM(node) {
        const { src, alt, title } = node.attrs
        const attrs = { ...imageDisplay(src), alt, title }
        return title
          ? ['span', { class: 'captioned' }, ['img', attrs], ['small', title]]
          : ['img', attrs]
      },
    })
    .append({
      math_inline: {
        inline: true,
        group: 'inline',
        attrs: sourceAttrs,
        toDOM: n => [
          'span',
          { 'data-math': n.attrs.source },
          '$' + n.attrs.source + '$',
        ],
        parseDOM: [
          {
            tag: 'span[data-math]',
            getAttrs: dom => ({ source: dom.dataset.math }),
          },
        ],
      },
      math_block: {
        group: 'block',
        attrs: sourceAttrs,
        toDOM: n => [
          'div',
          { 'data-math': n.attrs.source },
          '$$' + n.attrs.source + '$$',
        ],
        parseDOM: [
          {
            tag: 'div[data-math]',
            getAttrs: dom => ({ source: dom.dataset.math }),
          },
        ],
      },
      diagram: {
        group: 'block',
        attrs: sourceAttrs,
        toDOM: n => ['pre', { 'data-diagram': n.attrs.source }, n.attrs.source],
        parseDOM: [
          {
            tag: 'pre[data-diagram]',
            priority: 60,
            getAttrs: dom => ({ source: dom.dataset.diagram }),
          },
        ],
      },
      tip: {
        group: 'block',
        content: 'block+',
        defining: true,
        attrs: { marker: { default: ':::' }, info: { default: 'tip' } },
        toDOM: () => ['div', { class: 'tip' }, 0],
        parseDOM: [{ tag: 'div.tip' }],
      },
      details: {
        group: 'block',
        content: 'summary block+',
        defining: true,
        attrs: { marker: { default: ':::' } },
        toDOM: () => ['details', { open: true }, 0],
        parseDOM: [{ tag: 'details' }],
      },
      summary: {
        content: 'text*',
        marks: '',
        isolating: true,
        toDOM: () => ['summary', 0],
        parseDOM: [{ tag: 'summary' }],
      },
      source_block: {
        ...common.nodes.code_block.spec,
        attrs: {},
        toDOM: () => ['pre', { class: 'visual__source' }, ['code', 0]],
        parseDOM: [
          {
            tag: 'pre.visual__source',
            priority: 60,
            preserveWhitespace: 'full',
          },
        ],
      },
      table: {
        group: 'block',
        content: 'row+',
        isolating: true,
        parseDOM: [{ tag: 'table' }],
        toDOM: () => ['table', ['tbody', 0]],
      },
      row: {
        content: 'cell+',
        parseDOM: [{ tag: 'tr' }],
        toDOM: () => ['tr', 0],
      },
      cell: {
        content: '(text | image | math_inline)*',
        isolating: true,
        attrs: { align: { default: null } },
        parseDOM: ['td', 'th'].map(tag => ({
          tag,
          getAttrs: (dom: HTMLElement) => ({
            align: alignment(dom.style.textAlign),
          }),
        })),
        toDOM: node => [
          'td',
          { style: node.attrs.align ? 'text-align:' + node.attrs.align : null },
          0,
        ],
      },
    }),
  marks: common.spec.marks
    .update('link', {
      ...common.marks.link.spec,
      parseDOM: [
        {
          tag: 'a[href]',
          getAttrs(dom) {
            const href = dom.getAttribute('href')!
            return md.validateLink(href)
              ? { href, title: dom.getAttribute('title') }
              : false
          },
        },
      ],
    })
    .append({
      strike: {
        parseDOM: [{ tag: 's' }, { tag: 'del' }],
        toDOM: () => ['s', 0],
      },
    }),
})
const visualParser = new MarkdownParser(visualSchema, md, {
  ...defaultMarkdownParser.tokens,
  math_inline: { node: 'math_inline', getAttrs: t => ({ source: t.content }) },
  math_block: {
    node: 'math_block',
    getAttrs: t => ({ source: t.content.replace(/\n$/, '') }),
  },
  diagram: {
    node: 'diagram',
    getAttrs: t => ({ source: t.content.replace(/\n$/, '') }),
  },
  source_block: { block: 'source_block', noCloseToken: true },
  container_tip: {
    block: 'tip',
    getAttrs: t => ({ marker: t.markup, info: t.info.trim() }),
  },
  container_details: {
    block: 'details',
    getAttrs: t => ({ marker: t.markup }),
  },
  summary: { block: 'summary', noCloseToken: true },
  s: { mark: 'strike' },
  table: { block: 'table' },
  thead: { ignore: true },
  tbody: { ignore: true },
  tr: { block: 'row' },
  th: cell,
  td: cell,
})
export function parseVisual(source: string) {
  return visualParser.parse(source, { visual: true })
}
const serializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    math_inline(state, node, parent, index) {
      // 英文单词紧邻定界符会让 Markdown 将公式当成普通文本。
      const before = parent.maybeChild(index - 1)
      const after = parent.maybeChild(index + 1)
      if (
        before?.type === node.type ||
        /[a-zA-Z0-9_]$/.test(before?.text ?? '')
      )
        state.write(' ')
      state.write('$' + node.attrs.source + '$')
      if (/^[a-zA-Z0-9_]/.test(after?.text ?? '')) state.write(' ')
    },
    math_block(state, node) {
      state.write('$$\n')
      state.text(node.attrs.source, false)
      state.write('\n')
      state.write('$$')
      state.closeBlock(node)
    },
    diagram(state, node) {
      const code = visualSchema.nodes.code_block.create(
        { params: 'mermaid' },
        node.attrs.source ? visualSchema.text(node.attrs.source) : null
      )
      defaultMarkdownSerializer.nodes.code_block(state, code, node, 0)
    },
    source_block(state, node) {
      state.text(node.textContent, false)
      state.closeBlock(node)
    },
    tip(state, node) {
      state.write(node.attrs.marker + ' ' + node.attrs.info + '\n')
      state.renderContent(node)
      state.write(node.attrs.marker)
      state.closeBlock(node)
    },
    details(state, node) {
      state.write(node.attrs.marker + ' details')
      state.renderContent(node)
      state.write(node.attrs.marker)
      state.closeBlock(node)
    },
    summary(state, node) {
      state.write((node.textContent ? ' ' + node.textContent : '') + '\n')
    },
    table(state, table) {
      table.forEach((row, _, i) => {
        state.write('|')
        row.forEach(cell => {
          state.write(' ' + cellSource(cell) + ' |')
        })
        state.write('\n')
        if (!i)
          state.write('| ' + row.children.map(dividerFor).join(' | ') + ' |\n')
      })
      state.closeBlock(table)
    },
  },
  {
    ...defaultMarkdownSerializer.marks,
    strike: { open: '~~', close: '~~', expelEnclosingWhitespace: true },
  }
)

export function toSource(doc: Node) {
  return serializer.serialize(doc)
}

export function cellSource(cell: Node): string {
  const paragraph = visualSchema.nodes.paragraph.create(null, cell.content)
  return toSource(visualSchema.nodes.doc.create(null, paragraph)).replaceAll(
    '|',
    '\\|'
  )
}

function checkedDocument(markdown: string) {
  const doc = parseVisual(markdown)
  const normalized = toSource(doc)
  if (
    normalized !== markdown.trimEnd() &&
    md.render(normalized) !== md.render(markdown)
  )
    return null
  return doc
}

// 只有整篇转换会改变排版时，才按 Markdown 顶层块定位需要保留的原文。
export function visualDocument(markdown: string) {
  const doc = checkedDocument(markdown)
  if (doc) return doc
  const lines = markdown.split('\n')
  const starts = md
    .parse(markdown, {})
    .flatMap(token => (token.level === 0 && token.map ? [token.map[0]] : []))
  const blocks: Node[] = []
  for (const [i, start] of starts.entries()) {
    const source = lines
      .slice(start, starts[i + 1])
      .join('\n')
      .replace(/\n+$/, '')
    const part = checkedDocument(source)
    if (part) blocks.push(...part.children)
    else
      blocks.push(
        visualSchema.nodes.source_block.create(null, visualSchema.text(source))
      )
  }
  // 跨块引用等内容仍需整篇核对，避免丢失引用定义。
  if (!blocks.length) return null
  const mixed = visualSchema.nodes.doc.create(null, blocks)
  return md.render(toSource(mixed)) === md.render(markdown) ? mixed : null
}
