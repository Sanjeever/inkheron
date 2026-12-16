import { useRef } from 'react'
import {
  Columns2,
  Download,
  Eye,
  BookOpen,
  FileInput,
  Ellipsis,
  NotebookPen,
  PenLine,
} from 'lucide-react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { downloadDraft } from './files'
import type { editorFormats } from './editor-toolbar'

export type Mode = 'write' | 'live' | 'split' | 'preview'

type Props = {
  lang: Locale
  data: Draft
  changed: boolean
  mode: Mode
  canSplit: boolean
  advancedFormats: ReturnType<typeof editorFormats>['advancedFormats']
  wrap: (left: string, right: string) => boolean
  dismiss: () => void
  resume: () => void
  switchMode: (mode: Mode) => void
  loadSample: () => void
  importFile: (file: File) => void
}
export function EditorOptions({
  lang,
  data,
  changed,
  mode,
  canSplit,
  advancedFormats,
  wrap,
  dismiss,
  resume,
  switchMode,
  loadSample,
  importFile,
}: Props) {
  const t = words(lang)
  const previewLabel =
    mode === 'preview' ? t('继续写作', 'Resume editing') : t('预览', 'Preview')

  const file = useRef<HTMLInputElement>(null)
  const more = useRef<HTMLDivElement>(null)
  return (
    <>
      <button
        className='button button--icon'
        aria-label={previewLabel}
        title={previewLabel}
        onClick={() => {
          dismiss()
          if (mode === 'preview') resume()
          else switchMode('preview')
        }}
      >
        {mode === 'preview' ? <PenLine size={16} /> : <Eye size={16} />}
      </button>
      <button
        className='button button--icon'
        aria-label={t('更多', 'More')}
        title={t('更多', 'More')}
        popoverTarget='editor-options'
      >
        <Ellipsis size={17} />
      </button>
      <div
        className='editor-menu'
        id='editor-options'
        popover='auto'
        ref={more}
      >
        {(
          [
            ['live', NotebookPen, t('可视化编辑', 'Visual editor')],
            ['write', PenLine, t('源码', 'Source')],
            ['split', Columns2, t('分栏', 'Split')],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            hidden={id === 'split' && !canSplit}
            title={label}
            aria-label={label}
            aria-pressed={mode === id}
            className='button button--icon'
            data-mode={id}
            onClick={() => {
              more.current?.hidePopover()
              if (id !== 'split') localStorage.setItem('inkheron.editor', id)
              switchMode(id)
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        {mode !== 'preview' &&
          advancedFormats.map(([Icon, name, key, left, right]) => (
            <button
              key={key}
              className='button button--icon'
              onClick={() => {
                more.current?.hidePopover()
                dismiss()
                wrap(left, right)
              }}
            >
              <Icon size={16} />
              {name}
            </button>
          ))}
        {!data.version && !changed && data.kind === 'post' && (
          <button
            className='button button--icon'
            onClick={() => {
              more.current?.hidePopover()
              dismiss()
              loadSample()
            }}
          >
            <BookOpen size={16} />
            {t('载入示例文章', 'Load sample post')}
          </button>
        )}
        <button
          className='button button--icon'
          onClick={() => {
            more.current?.hidePopover()
            file.current?.click()
          }}
        >
          <FileInput size={16} />
          {t('导入 Markdown', 'Import Markdown')}
        </button>
        <button
          className='button button--icon'
          onClick={() => {
            more.current?.hidePopover()
            downloadDraft(data)
          }}
        >
          <Download size={16} />
          {t('导出 Markdown', 'Export Markdown')}
        </button>
      </div>
      <input
        ref={file}
        hidden
        type='file'
        accept='.md,.markdown'
        onChange={e => {
          const f = e.target.files?.[0]
          if (
            f &&
            (!data.markdown ||
              confirm(t('替换当前草稿？', 'Replace this draft?')))
          )
            importFile(f)
          e.target.value = ''
        }}
      />
    </>
  )
}
