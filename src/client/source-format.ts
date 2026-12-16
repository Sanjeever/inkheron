import type { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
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

export function formatSource(view: EditorView, left: string, right: string) {
  const range = view.state.selection.main
  if (!right) return formatLines(view, left)
  const { from, to } = range
  const text = view.state.sliceDoc(from, to)
  const remove =
    from >= left.length &&
    view.state.sliceDoc(from - left.length, from) === left &&
    view.state.sliceDoc(to, to + right.length) === right
  const anchor = remove ? from - left.length : from + left.length
  view.dispatch({
    changes: remove
      ? { from: anchor, to: to + right.length, insert: text }
      : { from, to, insert: left + text + right },
    selection: { anchor, head: anchor + text.length },
    scrollIntoView: true,
    userEvent: 'input.format',
  })
  view.focus()
  return true
}
