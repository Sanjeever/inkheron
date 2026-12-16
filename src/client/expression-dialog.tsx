import { useEffect, useRef, useState } from 'react'
import type { EditorView } from 'prosemirror-view'
import type { Locale } from '../shared/content'
import { words, Select } from '../shared/ui'
import type { Expression } from './visual-editor'
import { visualSchema } from './visual-document'

export function ExpressionDialog({
  view,
  lang,
  request,
  close,
}: {
  view: EditorView
  lang: Locale
  request: Expression
  close: () => void
}) {
  const t = words(lang)
  const dialog = useRef<HTMLDialogElement>(null)
  const { position } = request
  const { doc, selection } = view.state
  const [kind, setKind] = useState(request.kind)
  const diagram = kind === 'diagram'
  const initial =
    position === undefined
      ? doc.textBetween(selection.from, selection.to, '\n')
      : doc.nodeAt(position)!.attrs.source
  useEffect(() => {
    dialog.current!.showModal()
  }, [])
  function dismiss() {
    dialog.current!.close()
    close()
    view.focus()
  }
  return (
    <dialog
      ref={dialog}
      className='m-auto max-h-[90dvh] w-[min(94vw,500px)] p-5'
      aria-labelledby='expression-title'
      onCancel={dismiss}
      onKeyDown={e => e.stopPropagation()}
    >
      <form
        className='flex flex-col gap-[17px]'
        onSubmit={e => {
          e.preventDefault()
          const input = e.currentTarget.elements.namedItem(
            'source'
          ) as HTMLTextAreaElement
          const source = input.value.trim()
          if (
            !source ||
            (!diagram &&
              (kind === 'math_inline'
                ? /(^|[^\\])\$|\n/.test(source)
                : /\$\$\s*$/m.test(source)))
          ) {
            input.setCustomValidity(
              !source
                ? t('请输入内容', 'Enter a value')
                : t(
                    '请输入不带定界符的公式',
                    'Enter a formula without delimiters'
                  )
            )
            input.reportValidity()
            return
          }
          const tr = view.state.tr
          if (position === undefined)
            tr.replaceSelectionWith(visualSchema.nodes[kind].create({ source }))
          else tr.setNodeMarkup(position, undefined, { source })
          view.dispatch(tr.scrollIntoView())
          dismiss()
        }}
      >
        <h2 id='expression-title'>
          {diagram ? t('编辑流程图', 'Edit diagram') : t('公式', 'Math')}
        </h2>
        {position === undefined && (
          <Select
            aria-label={t('公式类型', 'Formula type')}
            value={kind}
            onChange={e => {
              dialog.current?.querySelector('textarea')?.setCustomValidity('')
              setKind(e.target.value as Expression['kind'])
            }}
          >
            <option value='math_inline'>{t('行内公式', 'Inline math')}</option>
            <option value='math_block'>{t('独立公式', 'Display math')}</option>
          </Select>
        )}
        <label>
          {diagram ? 'Mermaid' : 'LaTeX'}
          <textarea
            name='source'
            className='font-mono text-[14px] leading-[1.6]'
            rows={diagram ? 10 : 4}
            spellCheck={false}
            required
            defaultValue={initial}
            onInput={e => e.currentTarget.setCustomValidity('')}
          />
        </label>
        <div className='flex items-center justify-end gap-2.5'>
          <button
            type='button'
            className='button button--secondary'
            onClick={dismiss}
          >
            {t('取消', 'Cancel')}
          </button>
          <button className='button button--primary'>
            {t('应用', 'Apply')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
