import MarkdownIt from 'markdown-it'
import { imageDisplay } from '../shared/images'
import { Schema, type Node } from 'prosemirror-model'
import {
  MarkdownParser,
  MarkdownSerializer,
  schema as common,
  defaultMarkdownParser,
  defaultMarkdownSerializer,
} from 'prosemirror-markdown'

const md = new MarkdownIt({ html: false })
export const visualSchema = new Schema({
  nodes: common.spec.nodes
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
        content: '(text | image)*',
        isolating: true,
        parseDOM: [{ tag: 'td' }, { tag: 'th' }],
        toDOM: () => ['td', 0],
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
export const visualParser = new MarkdownParser(visualSchema, md, {
  ...defaultMarkdownParser.tokens,
  s: { mark: 'strike' },
  table: { block: 'table' },
  thead: { ignore: true },
  tbody: { ignore: true },
  tr: { block: 'row' },
  th: { block: 'cell' },
  td: { block: 'cell' },
})
const serializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    table(state, table) {
      table.forEach((row, _, i) => {
        state.write('|')
        row.forEach(cell => {
          state.write(' ' + cellSource(cell) + ' |')
        })
        state.write('\n')
        if (!i) state.write('|' + ' --- |'.repeat(row.childCount) + '\n')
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

// 切换模式前校验排版。保留扩展语法和无法无损转换的源文。
export function visualDocument(markdown: string) {
  if (/^\s*:::|\$\$|\$[^$\n]+\$/m.test(markdown)) return null
  const doc = visualParser.parse(markdown)
  const normalized = toSource(doc)
  if (
    normalized !== markdown.trimEnd() &&
    md.render(normalized) !== md.render(markdown)
  )
    return null
  return doc
}
