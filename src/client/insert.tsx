import { useEffect, useRef, useState } from 'react'
import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'

export function tableAtCursor(state: EditorState) {
  const { head } = state.selection.main
  const tree = syntaxTree(state)
  let node = tree.resolveInner(
    head,
    head === state.doc.lineAt(head).from ? 1 : -1
  )
  while (node.name !== 'Table' && node.parent) node = node.parent
  if (node.name !== 'Table') return
  const rows: string[][] = []
  let divider: string[] = []
  for (let row = node.firstChild; row; row = row.nextSibling) {
    if (row.name === 'TableDelimiter') {
      divider = state
        .sliceDoc(row.from, row.to)
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map(cell => cell.trim())
      continue
    }
    const cells: string[] = []
    let start = row.from
    for (const pipe of row.getChildren('TableDelimiter')) {
      if (pipe.from !== row.from)
        cells.push(state.sliceDoc(start, pipe.from).trim())
      start = pipe.to
    }
    if (start < row.to && state.sliceDoc(start, row.to).trim())
      cells.push(state.sliceDoc(start, row.to).trim())
    rows.push(cells)
  }
  const width = rows.reduce((n, row) => Math.max(n, row.length), divider.length)
  for (const row of rows) while (row.length < width) row.push('')
  return { rows, divider, from: node.from, to: node.to }
}

export function Insert({
  view,
  kind,
  lang,
  close,
}: {
  view: EditorView
  kind: 'link' | 'table'
  lang: Locale
  close: () => void
}) {
  const t = words(lang)
  const dialog = useRef<HTMLDialogElement>(null)
  const [existing] = useState(() =>
    kind === 'table' ? tableAtCursor(view.state) : undefined
  )
  const [rows, change] = useState(
    existing?.rows ?? [
      ['', ''],
      ['', ''],
    ]
  )
  const { from, to } = view.state.selection.main
  const selection = view.state.sliceDoc(from, to)
  useEffect(() => {
    dialog.current!.showModal()
  }, [])
  function apply(insert: string) {
    const start = existing?.from ?? from
    view.dispatch({
      changes: { from: start, to: existing?.to ?? to, insert },
      selection: { anchor: start + insert.length },
      scrollIntoView: true,
      userEvent: 'input.format',
    })
    close()
  }
  return (
    <dialog
      className='insertDialog'
      ref={dialog}
      onCancel={close}
      aria-labelledby='insert-title'
      onKeyDown={event => event.stopPropagation()}
    >
      <form
        className='stack'
        onSubmit={event => {
          event.preventDefault()
          if (kind === 'link') {
            const fields = new FormData(event.currentTarget)
            const url = String(fields.get('url'))
              .trim()
              .replaceAll(' ', '%20')
              .replaceAll('(', '%28')
              .replaceAll(')', '%29')
            const text = String(fields.get('text')).trim() || url
            apply('[' + text.replace(/([\[\]\\])/g, '\\$1') + '](' + url + ')')
            return
          }
          const lines = rows.map(row =>
            row.map(cell => cell.replace(/(?<!\\)\|/g, '\\|'))
          )
          lines.splice(
            1,
            0,
            rows[0].map((_, i) => existing?.divider[i] ?? '---')
          )
          const table = lines
            .map(row => '| ' + row.join(' | ') + ' |')
            .join('\n')
          apply(existing ? table : (from ? '\n\n' : '') + table + '\n\n')
        }}
      >
        <h2 id='insert-title'>
          {kind === 'link' ? t('插入链接', 'Insert link') : t('表格', 'Table')}
        </h2>
        {kind === 'link' ? (
          <>
            <label>
              {t('链接文字', 'Link text')}
              <input name='text' defaultValue={selection} />
            </label>
            <label>
              {t('网址', 'URL')}
              <input
                name='url'
                required
                inputMode='url'
                pattern='(https?://|/|#|mailto:).+'
                placeholder='https://'
              />
            </label>
          </>
        ) : (
          <>
            <div className='tableInputs'>
              <table>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>
                          <input
                            aria-label={t(
                              `第 ${i + 1} 行第 ${j + 1} 列`,
                              `Row ${i + 1} column ${j + 1}`
                            )}
                            value={cell}
                            placeholder={i === 0 ? t('表头', 'Heading') : ''}
                            onChange={event =>
                              change(
                                rows.map((line, k) =>
                                  i === k
                                    ? line.map((v, l) =>
                                        j === l ? event.target.value : v
                                      )
                                    : line
                                )
                              )
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className='row'>
              <button
                type='button'
                onClick={() => change([...rows, rows[0].map(() => '')])}
              >
                {t('添加行', 'Add row')}
              </button>
              <button
                type='button'
                onClick={() => change(rows.map(row => [...row, '']))}
              >
                {t('添加列', 'Add column')}
              </button>
            </div>
          </>
        )}
        <div className='row'>
          <button type='button' className='secondary' onClick={close}>
            {t('取消', 'Cancel')}
          </button>
          <button className='primary'>
            {existing ? t('更新表格', 'Update table') : t('插入', 'Insert')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
