import { useEffect, useRef, useState } from 'react'
import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { Locale } from '../shared/content'
import { Select, words } from '../shared/ui'
import { cellsInRow } from './source-format'
import type { EditorView as VisualView } from 'prosemirror-view'
import {
  cellSource,
  dividerFor,
  parseVisual,
  visualSchema,
} from './visual-document'
import { removeTable, tableAtCell } from './visual-editor'

function selectedTable(view: VisualView) {
  const range = tableAtCell(view.state)
  if (!range) return
  return {
    rows: range.table.children.map(row => row.children.map(cellSource)),
    divider: range.table.firstChild!.children.map(dividerFor),
    from: range.from,
    to: range.to,
  }
}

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
    rows.push(cellsInRow(state, row))
  }
  const width = rows.reduce((n, row) => Math.max(n, row.length), divider.length)
  for (const row of rows) while (row.length < width) row.push('')
  return { rows, divider, from: node.from, to: node.to }
}

export function Insert({
  view,
  visual,
  kind,
  lang,
  close: dismiss,
}: {
  view: EditorView | null
  visual: VisualView | null
  kind: 'link' | 'table'
  lang: Locale
  close: () => void
}) {
  const t = words(lang)
  const dialog = useRef<HTMLDialogElement>(null)
  const [existing] = useState(() => {
    if (kind !== 'table') return
    return visual ? selectedTable(visual) : tableAtCursor(view!.state)
  })
  const [rows, change] = useState(
    existing?.rows ?? [
      ['', ''],
      ['', ''],
    ]
  )
  const { from, to } = visual
    ? visual.state.selection
    : view!.state.selection.main
  const selection = visual
    ? visual.state.doc.textBetween(from, to)
    : view!.state.sliceDoc(from, to)
  useEffect(() => {
    dialog.current!.showModal()
  }, [])
  function close() {
    dialog.current!.close()
    dismiss()
    ;(visual ?? view)?.focus()
  }
  function apply(insert: string) {
    const start = existing?.from ?? from
    if (visual) {
      const table = parseVisual(insert).firstChild!
      const tr = visual.state.tr
      if (existing) tr.replaceWith(existing.from, existing.to, table)
      else tr.replaceSelectionWith(table)
      visual.dispatch(tr.scrollIntoView())
      close()
      return
    }
    view!.dispatch({
      changes: { from: start, to: existing?.to ?? to, insert },
      selection: { anchor: start + insert.length },
      scrollIntoView: true,
      userEvent: 'input.format',
    })
    close()
  }
  return (
    <dialog
      className='m-auto max-h-[90dvh] w-[min(94vw,500px)] p-5'
      ref={dialog}
      onCancel={close}
      aria-labelledby='insert-title'
      onKeyDown={event => event.stopPropagation()}
    >
      <form
        className='flex flex-col gap-[17px]'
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
            if (visual) {
              const mark = visualSchema.marks.link.create({ href: url })
              visual.dispatch(
                visual.state.tr
                  .replaceSelectionWith(visualSchema.text(text, [mark]), false)
                  .scrollIntoView()
              )
              close()
              return
            }
            apply('[' + text.replace(/([[\]\\])/g, '\\$1') + '](' + url + ')')
            return
          }
          const lines = rows.map(row =>
            row.map(cell => cell.replace(/(?<!\\)\|/g, '\\|'))
          )
          const fields = new FormData(event.currentTarget)
          lines.splice(1, 0, fields.getAll('alignment').map(String))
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
            <div className='table-inputs overflow-auto p-[3px]'>
              <table className='w-full'>
                <thead>
                  <tr>
                    {rows[0].map((_, i) => {
                      const marker = existing?.divider[i] ?? '---'
                      return (
                        <th className='pb-1 font-normal' key={i}>
                          <Select
                            name='alignment'
                            aria-label={t(
                              `第 ${i + 1} 列对齐`,
                              `Column ${i + 1} alignment`
                            )}
                            defaultValue={marker.replace(/-+/, '---')}
                          >
                            <option value='---'>{t('默认', 'Default')}</option>
                            <option value=':---'>{t('左对齐', 'Left')}</option>
                            <option value=':---:'>{t('居中', 'Center')}</option>
                            <option value='---:'>{t('右对齐', 'Right')}</option>
                          </Select>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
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
                            className='min-w-30'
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
            <div className='flex flex-wrap items-center gap-2.5'>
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
              {existing && (
                <button
                  type='button'
                  className='button button--secondary button--danger ms-auto'
                  onClick={() => {
                    if (!visual) return apply('')
                    visual.dispatch(removeTable(visual.state, existing))
                    close()
                  }}
                >
                  {t('删除表格', 'Delete table')}
                </button>
              )}
            </div>
          </>
        )}
        <div className='flex items-center justify-end gap-2.5'>
          <button
            type='button'
            className='button button--secondary'
            onClick={close}
          >
            {t('取消', 'Cancel')}
          </button>
          <button className='button button--primary'>
            {existing ? t('更新表格', 'Update table') : t('插入', 'Insert')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
