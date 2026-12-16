import type { Ref, RefObject } from 'react'
import { TextSelection } from 'prosemirror-state'
import { markdownLanguage } from '@codemirror/lang-markdown'
import { EditorView } from '@codemirror/view'
import { undo, redo } from '@codemirror/commands'
import {
  ImagePlus,
  Ellipsis,
  Bold,
  Italic,
  Link,
  Code,
  Heading,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Table,
  Undo,
  Redo,
  ListTree,
  Sigma,
} from 'lucide-react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { visualSchema } from './visual-document'
import { formatVisual, type openVisual } from './visual-editor'

export function editorFormats(lang: Locale) {
  const t = words(lang)
  const formats = [
    [Bold, t('加粗', 'Bold'), 'Mod-b', '**', '**'],
    [Italic, t('斜体', 'Italic'), 'Mod-i', '*', '*'],
    [Link, t('链接', 'Link'), 'Mod-k', 'link', ''],
    [Heading2, t('标题 2', 'Heading 2'), 'Mod-Alt-2', '## ', ''],
    [Heading3, t('标题 3', 'Heading 3'), 'Mod-Alt-3', '### ', ''],
    [List, t('无序列表', 'Bulleted list'), 'Mod-Shift-8', '- ', ''],
    [ListOrdered, t('有序列表', 'Numbered list'), 'Mod-Shift-7', '1. ', ''],
    [Quote, t('引用', 'Quote'), 'Mod-Shift-.', '> ', ''],
    [Table, t('表格', 'Table'), 'Mod-Alt-t', 'table', ''],
  ] as const
  const advancedFormats = [
    [Code, t('代码', 'Code'), 'Mod-e', '`', '`'],
    [Sigma, t('公式', 'Math'), 'Mod-Shift-m', '$', '$'],
  ] as const
  return { formats, advancedFormats }
}

type Outline = { line: number; text: string }[]
type Props = {
  lang: Locale
  data: Draft
  showLanguage: boolean
  preview: boolean
  compact: boolean
  formats: ReturnType<typeof editorFormats>['formats']
  wrap: (left: string, right: string) => boolean
  visual: RefObject<ReturnType<typeof openVisual> | null>
  cm: RefObject<EditorView | null>
  outline: Outline
  expand: (headings: Outline) => void
  busy: boolean
  media: boolean
  mediaButton: Ref<HTMLButtonElement>
  toggleMedia: () => void
}
export function EditorToolbar({
  lang,
  data,
  showLanguage,
  preview,
  compact,
  formats,
  wrap,
  visual,
  cm,
  outline,
  expand,
  busy,
  media,
  mediaButton,
  toggleMedia,
}: Props) {
  const t = words(lang)
  function formatButton([
    Icon,
    name,
    key,
    left,
    right,
  ]: (typeof formats)[number]) {
    return (
      <button
        key={key}
        className='button button--icon'
        title={name + ' · ' + key.replace('Mod', 'Ctrl/⌘')}
        aria-label={name}
        onClick={event => {
          event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
          wrap(left, right)
        }}
      >
        <Icon size={16} />
        {compact || Icon === Heading2 || Icon === Heading3 ? (
          <span>{name}</span>
        ) : null}
      </button>
    )
  }
  function formatMenu(
    id: string,
    label: string,
    Icon: typeof Heading,
    children: React.ReactNode
  ) {
    return (
      <>
        <button
          className='button button--icon'
          popoverTarget={id}
          aria-label={label}
          title={label}
          onClick={event => {
            const menu = document.getElementById(id)!
            const rect = event.currentTarget.getBoundingClientRect()
            menu.style.left =
              Math.max(8, Math.min(rect.left, window.innerWidth - 190)) + 'px'
            menu.style.top =
              Math.min(rect.bottom + 4, window.innerHeight / 2) + 'px'
          }}
        >
          <Icon size={16} />
        </button>
        <div
          popover='auto'
          className='editor-menu'
          id={id}
          onClick={e => {
            if ((e.target as Element).closest('button'))
              e.currentTarget.hidePopover()
          }}
        >
          {children}
        </div>
      </>
    )
  }
  const extras = (
    <>
      {formats.slice(6).map(formatButton)}
      <button
        className='button button--icon editor-toolbar__undo'
        aria-label={t('撤销', 'Undo')}
        title={t('撤销', 'Undo') + ' · Ctrl/⌘ Z'}
        onClick={() =>
          visual.current
            ? formatVisual(visual.current, 'undo')
            : undo(cm.current!)
        }
      >
        <Undo size={16} />
        {compact && <span>{t('撤销', 'Undo')}</span>}
      </button>
      <button
        className='button button--icon'
        aria-label={t('重做', 'Redo')}
        title={t('重做', 'Redo') + ' · Ctrl/⌘ Shift Z'}
        onClick={() =>
          visual.current
            ? formatVisual(visual.current, 'redo')
            : redo(cm.current!)
        }
      >
        <Redo size={16} />
        {compact && <span>{t('重做', 'Redo')}</span>}
      </button>
      <button
        className='button button--icon'
        aria-label={t('大纲', 'Outline')}
        title={t('大纲', 'Outline')}
        aria-expanded={!!outline.length}
        onClick={() => {
          if (outline.length) return expand([])
          const headings: typeof outline = []
          if (visual.current)
            visual.current.state.doc.descendants((node, pos) => {
              if (node.type === visualSchema.nodes.heading)
                headings.push({ line: pos + 1, text: node.textContent })
            })
          else
            markdownLanguage.parser.parse(data.markdown).iterate({
              enter(node) {
                if (/^(ATX|Setext)Heading/.test(node.name))
                  headings.push({
                    line: node.from,
                    text: data.markdown
                      .slice(node.from, node.to)
                      .split('\n')[0],
                  })
              },
            })
          expand(
            headings.length ? headings : [{ line: 0, text: t('文首', 'Top') }]
          )
        }}
      >
        <ListTree size={16} />
        {compact && <span>{t('大纲', 'Outline')}</span>}
      </button>
    </>
  )
  return (
    <>
      <div className='editor-toolbar mt-4 mb-6 flex flex-wrap items-center gap-1 border-b border-line pb-3 text-[13px] text-muted'>
        {showLanguage && (
          <span
            className='mr-1 border-r border-line pr-3 font-mono text-[12px] leading-[normal] whitespace-nowrap'
            lang={data.locale}
          >
            {data.locale === 'en' ? 'EN' : '中文'}
          </span>
        )}
        {!preview && (
          <>
            {formats.slice(0, 3).map(formatButton)}
            {formatMenu(
              'heading-menu',
              t('标题级别', 'Headings'),
              Heading,
              formats.slice(3, 5).map(formatButton)
            )}
            {formatButton(formats[5])}
            {compact
              ? formatMenu(
                  'format-menu',
                  t('更多格式', 'More formatting'),
                  Ellipsis,
                  extras
                )
              : extras}
            <button
              ref={mediaButton}
              className='button button--icon editor-toolbar__media gap-[5px] px-[5px]'
              aria-label={t('插入图片', 'Insert image')}
              title={t('插入图片', 'Insert image')}
              disabled={busy}
              aria-expanded={media}
              onClick={toggleMedia}
            >
              <ImagePlus size={16} />
              <span>{t('图片', 'Image')}</span>
            </button>
          </>
        )}
      </div>
      {!!outline.length && !preview && (
        <nav className='editor__outline my-4 flex max-h-[38vh] flex-col items-start gap-[17px] overflow-auto'>
          {outline.map(h => (
            <button
              key={h.line}
              onClick={() => {
                expand([])
                if (visual.current) {
                  const view = visual.current
                  view.dispatch(
                    view.state.tr
                      .setSelection(
                        TextSelection.near(view.state.doc.resolve(h.line))
                      )
                      .scrollIntoView()
                  )
                  view.focus()
                  return
                }
                cm.current!.dispatch({
                  selection: { anchor: h.line },
                  effects: EditorView.scrollIntoView(h.line, { y: 'center' }),
                })
                cm.current!.focus()
              }}
            >
              {h.text}
            </button>
          ))}
        </nav>
      )}
    </>
  )
}
