import TurndownService from 'turndown'
import { keymap } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type ViewUpdate,
} from '@codemirror/view'

class InlineImage extends WidgetType {
  constructor(
    readonly url: string,
    readonly alt: string
  ) {
    super()
  }
  eq(other: InlineImage) {
    return this.url === other.url && this.alt === other.alt
  }
  toDOM(view: EditorView) {
    const img = document.createElement('img')
    img.className = 'live-image'
    img.alt = this.alt
    img.onload = () => view.requestMeasure()
    img.src = this.url
    return img
  }
}

export function cellsInRow(
  state: EditorState,
  row: ReturnType<typeof syntaxTree>['topNode']
) {
  const cells: string[] = []
  let start = row.from
  for (const pipe of row.getChildren('TableDelimiter')) {
    if (pipe.from !== row.from)
      cells.push(state.sliceDoc(start, pipe.from).trim())
    start = pipe.to
  }
  if (start < row.to && state.sliceDoc(start, row.to).trim())
    cells.push(state.sliceDoc(start, row.to).trim())
  return cells
}
class TableLine extends WidgetType {
  constructor(
    readonly cells: string[],
    readonly heading: boolean
  ) {
    super()
  }
  eq(other: TableLine) {
    return (
      this.heading === other.heading &&
      this.cells.length === other.cells.length &&
      this.cells.every((v, i) => v === other.cells[i])
    )
  }
  ignoreEvent(event: Event) {
    return event.type !== 'click'
  }
  toDOM() {
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'live-row'
    for (const value of this.cells) {
      const cell = document.createElement(this.heading ? 'strong' : 'span')
      cell.textContent = value
      row.appendChild(cell)
    }
    return row
  }
}
const inlineStyles: Record<string, string> = {
  StrongEmphasis: 'live-strong',
  Emphasis: 'live-em',
  InlineCode: 'live-code',
  Strikethrough: 'live-strike',
  Link: 'live-link',
}

// 仅装饰可见语法节点。光标或选区所在行保留全部标记，便于修改。
function decorate(view: EditorView) {
  const { state } = view
  const tree = syntaxTree(state)
  const ranges: Range<Decoration>[] = []
  const active = view.hasFocus
    ? state.selection.ranges.map(range => ({
        from: state.doc.lineAt(range.from).from,
        to: state.doc.lineAt(range.to).to,
      }))
    : []
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        const { name, from: start, to: end } = node
        if (name === 'TableHeader' || name === 'TableRow') {
          ranges.push(
            Decoration.replace({
              widget: new TableLine(
                cellsInRow(state, node.node),
                name === 'TableHeader'
              ),
            }).range(start, end)
          )
          return false
        }
        if (name === 'TableDelimiter' && node.node.parent?.name === 'Table') {
          ranges.push(
            Decoration.line({ class: 'live-divider' }).range(
              state.doc.lineAt(start).from
            )
          )
          return false
        }
        if (name === 'Image') {
          const target = node.node.getChild('URL')
          if (!target || state.doc.lineAt(start).to < end) return false
          const url = state.sliceDoc(target.from, target.to)
          if (/^(?:\/media\/[a-f0-9-]+$|https?:\/\/)/i.test(url)) {
            const alt = state.sliceDoc(start + 2, target.from - 2)
            ranges.push(
              Decoration.replace({ widget: new InlineImage(url, alt) }).range(
                start,
                end
              )
            )
          }
          return false
        }
        if (name === 'FencedCode') {
          const first = state.doc.lineAt(start)
          const last = state.doc.lineAt(end)
          const closed =
            node.node.lastChild?.name === 'CodeMark' &&
            last.number !== first.number
          for (
            let i = Math.max(first.number, state.doc.lineAt(from).number);
            i <= Math.min(last.number, state.doc.lineAt(to).number);
            i++
          ) {
            const line = state.doc.line(i)
            const marker = i === first.number || (closed && i === last.number)
            if (
              marker &&
              !active.some(r => r.from <= line.to && r.to >= line.from)
            ) {
              ranges.push(Decoration.replace({}).range(line.from, line.to))
            }
            ranges.push(
              Decoration.line({ class: 'live-block' }).range(line.from)
            )
          }
          return false
        }
        if (name === 'QuoteMark') {
          const line = state.doc.lineAt(start)
          if (start === line.from) {
            ranges.push(
              Decoration.line({ class: 'live-quote' }).range(line.from)
            )
            if (!active.some(r => r.from <= end && r.to >= start))
              ranges.push(Decoration.replace({}).range(start, end))
          }
          return false
        }
        if (name === 'CodeBlock') return false
        const heading = name.startsWith('ATXHeading')
        const style = inlineStyles[name]
        if (!heading && !style) return
        if (start === end || active.some(r => r.from <= end && r.to >= start))
          return
        if (state.doc.lineAt(start).to < end) return
        const hide = (a: number, b: number) => {
          if (a < b) ranges.push(Decoration.replace({}).range(a, b))
        }
        if (heading) {
          const line = state.doc.lineAt(start)
          ranges.push(
            Decoration.line({
              class: 'live-heading live-h' + name.slice(-1),
            }).range(line.from)
          )
          const first = node.node.firstChild
          if (first?.name === 'HeaderMark') {
            const space = state.sliceDoc(first.to, first.to + 1)
            hide(
              first.from,
              first.to + (space === ' ' || space === '\t' ? 1 : 0)
            )
          }
          const last = node.node.lastChild
          if (last?.name === 'HeaderMark' && last.from !== first?.from)
            hide(last.from, last.to)
          return
        }
        if (name === 'Link') {
          const labelEnd = node.node.getChildren('LinkMark')[1]
          if (!labelEnd || state.sliceDoc(labelEnd.from, labelEnd.to) !== ']')
            return
          hide(start, start + 1)
          hide(labelEnd.from, end)
        } else {
          const first = node.node.firstChild
          const last = node.node.lastChild
          if (!first || !last || first.to > last.from) return
          hide(first.from, first.to)
          hide(last.from, last.to)
        }
        ranges.push(Decoration.mark({ class: style }).range(start, end))
      },
    })
  }
  return Decoration.set(ranges, true)
}

const paste = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
})
paste.remove(['script', 'style', 'iframe', 'object', 'noscript'])

function insideCode(state: EditorState, pos: number) {
  for (let node = syntaxTree(state).resolveInner(pos, -1); node;) {
    if (['FencedCode', 'CodeBlock', 'InlineCode'].includes(node.name))
      return true
    if (!node.parent) break
    node = node.parent
  }
  return false
}

function lineBreak(view: EditorView, soft: boolean) {
  const { state } = view
  const range = state.selection.main
  const line = state.doc.lineAt(range.from)
  // 代码、表格和列表交给 Markdown 的原生键位处理，避免破坏缩进和编号。
  if (
    view.composing ||
    insideCode(state, range.from) ||
    /^\s*(?:>|\||[-*+]\s|\d+[.)]\s)/.test(line.text)
  )
    return false
  const newline = soft ? '  \n' : line.length ? '\n\n' : '\n'
  view.dispatch({
    ...state.replaceSelection(newline),
    userEvent: 'input.type',
    scrollIntoView: true,
  })
  return true
}

export function formatLines(view: EditorView, marker: string) {
  const { state } = view
  const { from, to } = state.selection.main
  const start = state.doc.lineAt(from).number
  const end = state.doc.lineAt(Math.max(from, to - 1)).number
  const lines = Array.from({ length: end - start + 1 }, (_, i) =>
    state.doc.line(start + i)
  ).filter(line => start === end || line.text.trim())
  const numbered = marker === '1. '
  const remove = lines.every(line =>
    numbered ? /^\d+\. /.test(line.text) : line.text.startsWith(marker)
  )
  const changes = state.changes(
    lines.map((line, i) => {
      const prefix = line.text.match(/^(?:#{1,6}|>|[-*+]|\d+[.)]) /)?.[0] ?? ''
      return {
        from: line.from,
        to: line.from + prefix.length,
        insert: remove ? '' : numbered ? i + 1 + '. ' : marker,
      }
    })
  )
  view.dispatch({
    changes,
    selection: { anchor: changes.mapPos(from, 1), head: changes.mapPos(to, 1) },
    userEvent: 'input.format',
  })
  view.focus()
  return true
}

const decorations = ViewPlugin.fromClass(
  class {
    decorations
    constructor(view: EditorView) {
      this.decorations = decorate(view)
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        update.focusChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = decorate(update.view)
      }
    }
  },
  {
    decorations: plugin => plugin.decorations,
    provide: plugin =>
      EditorView.atomicRanges.of(view =>
        view.plugin(plugin)!.decorations.update({
          filter: (_from, _to, value) =>
            value.spec.widget instanceof InlineImage ||
            value.spec.widget instanceof TableLine,
        })
      ),
  }
)

export const liveMarkdown = [
  keymap.of([
    { key: 'Enter', run: view => lineBreak(view, false) },
    { key: 'Shift-Enter', run: view => lineBreak(view, true) },
  ]),
  EditorView.domEventHandlers({
    paste(event, view) {
      const data = event.clipboardData
      const html = data?.getData('text/html')
      if (
        !html ||
        data?.files.length ||
        insideCode(view.state, view.state.selection.main.from)
      )
        return false
      const text = paste.turndown(html)
      if (!text) return false
      view.dispatch({
        ...view.state.replaceSelection(text),
        userEvent: 'input.paste',
        scrollIntoView: true,
      })
      return true
    },
  }),
  decorations,
]
