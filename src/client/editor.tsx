import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { TextSelection } from 'prosemirror-state'
import { markdownLanguage } from '@codemirror/lang-markdown'
import { EditorView } from '@codemirror/view'
import { undo, redo } from '@codemirror/commands'
import {
  ArrowLeft,
  ArrowUpRight,
  Columns2,
  ChevronDown,
  Download,
  Eye,
  BookOpen,
  FileInput,
  ImagePlus,
  Ellipsis,
  NotebookPen,
  PenLine,
  Settings2,
  X,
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
import { samplePosts } from '../shared/samples'
import { MarkdownPreview } from './markdown-preview'
import Library from './library'
import { api, explain } from './api'
import { useDraftSync } from './draft-sync'
import { editorStatus } from './editor-status'
import { downloadDraft, fromMarkdown } from './files'
import { formatSource } from './source-format'
import { openSource } from './source-editor'
import { EditorSettings } from './editor-settings'
import { visualDocument, visualSchema } from './visual-document'
import { openVisual, formatVisual, type Expression } from './visual-editor'
import { ExpressionDialog } from './expression-dialog'
import { ImageDetails } from './image-details'
import { Insert } from './insert'
import 'katex/dist/katex.min.css'

type Props = {
  initial: Draft
  local?: Draft
  lang: Locale
  close: () => void
  showLanguage: boolean
}
type Mode = 'write' | 'live' | 'split' | 'preview'
export default function Editor({
  initial,
  local,
  lang,
  close,
  showLanguage,
}: Props) {
  const t = words(lang)
  const [error, setError] = useState('')
  const [busy, lock] = useState(false)
  const sync = useDraftSync({ initial, local, lang, busy, act, setError })
  const { data, meta, changed, saving, recovery, conflict, save } = sync
  const { status, livePath, publishLabel } = editorStatus(sync, lang)
  const settingsLabel =
    data.kind === 'page'
      ? t('页面设置', 'Page settings')
      : t('文章设置', 'Post settings')
  const [preferredMode, setMode] = useState<Mode>(() => {
    if (
      !local &&
      !meta.path &&
      initial.version === 1 &&
      initial.markdown === samplePosts[initial.locale].markdown
    )
      return 'preview'
    return localStorage.getItem('inkheron.editor') === 'write'
      ? 'write'
      : 'live'
  })
  const header = useRef<HTMLElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  const [canSplit, allowSplit] = useState(false)
  const mode = preferredMode === 'split' && !canSplit ? 'write' : preferredMode
  useLayoutEffect(() => {
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const size = entry.borderBoxSize[0]
        if (entry.target === header.current) {
          entry.target.parentElement!.style.setProperty(
            '--header-height',
            size.blockSize + 'px'
          )
        } else {
          setCompact(entry.contentRect.width <= 610)
          allowSplit(size.inlineSize > 760)
        }
      }
    })
    observer.observe(header.current!, { box: 'border-box' })
    observer.observe(sheet.current!, { box: 'border-box' })
    return () => observer.disconnect()
  }, [])
  const visual = useRef<ReturnType<typeof openVisual> | null>(null)
  const [imagePosition, editImage] = useState<number>()
  const [sourceOnly, setSourceOnly] = useState(false)
  const [expression, editExpression] = useState<Expression>()
  const [panel, showPanel] = useState(false)
  const [media, browse] = useState(false)
  const closePanel = useRef<HTMLButtonElement>(null)
  const panelButton = useRef<HTMLButtonElement>(null)
  const audience = useRef<HTMLSelectElement>(null)
  const mediaButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<{ focus: () => void } | null>(null)
  useLayoutEffect(() => {
    if (panel || media) closePanel.current?.focus()
    else returnFocus.current?.focus()
    returnFocus.current = null
  }, [panel, media])
  function dismiss() {
    if (panel) returnFocus.current = panelButton.current
    if (media) returnFocus.current = mediaButton.current
    showPanel(false)
    browse(false)
  }
  useEffect(() => {
    if (conflict) showPanel(false)
  }, [conflict])
  const [copied, setCopied] = useState(false)
  const copyLabel = t('复制链接', 'Copy link')
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  const host = useRef<HTMLDivElement>(null)
  const cm = useRef<EditorView | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const more = useRef<HTMLDivElement>(null)
  const previousMode = useRef<Mode>('live')
  const visualMode =
    mode === 'live' || (mode === 'preview' && previousMode.current === 'live')
  const [outline, expand] = useState<{ line: number; text: string }[]>([])
  const [insert, setInsert] = useState<'link' | 'table'>()
  function wrap(left: string, right: string) {
    if (left === 'link' || left === 'table') {
      setInsert(left)
      return true
    }
    if (visual.current) {
      if (left === '$') {
        editExpression({ kind: 'math_inline' })
        return true
      }
      formatVisual(visual.current, left)
      return true
    }
    return formatSource(cm.current!, left, right)
  }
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
        className='icon'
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
          className='icon'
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
          className='editorOptions'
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
  function change(patch: Partial<Draft>, fromView = false) {
    expand([])
    sync.edit(patch)
    if (!fromView && patch.markdown !== undefined) replaceBody(patch.markdown)
  }
  function replaceBody(markdown: string) {
    const editor = visual.current
    if (editor) {
      const doc = visualDocument(markdown)
      if (!doc) {
        setSourceOnly(true)
        setMode('write')
        return
      }
      editor.updateState(
        editor.state.apply(
          editor.state.tr
            .replaceWith(0, editor.state.doc.content.size, doc.content)
            .setMeta('addToHistory', false)
        )
      )
    } else if (cm.current && cm.current.state.doc.toString() !== markdown) {
      cm.current.dispatch({
        changes: { from: 0, to: cm.current.state.doc.length, insert: markdown },
      })
    }
  }
  async function compare() {
    const markdown = await sync.compare()
    showPanel(false)
    replaceBody(markdown)
  }
  function act(action: () => Promise<void>) {
    lock(true)
    setError('')
    action()
      .catch(e => setError(explain(lang, e)))
      .finally(() => lock(false))
  }
  async function sendImage(blob: File) {
    await save()
    const { url } = await api<{ url: string }>(
      'media?owner=' + data.id + '&name=' + encodeURIComponent(blob.name),
      'POST',
      blob
    )
    insertImage(url, blob.name)
  }
  function insertImage(url: string, alt: string) {
    const editor = visual.current
    if (editor)
      editor.dispatch(
        editor.state.tr
          .replaceSelectionWith(
            visualSchema.nodes.image.create({ src: url, alt })
          )
          .scrollIntoView()
      )
    else if (cm.current)
      cm.current.dispatch(
        cm.current.state.replaceSelection(
          '![' + alt.replace(/[[\]]/g, '') + '](' + url + ')'
        )
      )
  }
  function upload(files: File[]) {
    act(async () => {
      for (const file of files) await sendImage(file)
    })
  }
  const pasteImage = useEffectEvent(upload)
  useLayoutEffect(() => {
    if (visualMode) {
      const doc = visualDocument(sync.current().markdown)
      if (!doc) {
        setSourceOnly(true)
        setMode('write')
        return
      }
      setSourceOnly(false)
      const view = openVisual(
        host.current!,
        doc,
        lang,
        markdown => {
          if (markdown !== sync.current().markdown) change({ markdown }, true)
        },
        pasteImage,
        setInsert,
        editImage,
        editExpression
      )
      visual.current = view
      return () => {
        view.destroy()
        visual.current = null
      }
    }
    const source = openSource(
      host.current!,
      initial.id,
      sync.current().markdown,
      [...formats, ...advancedFormats].map(([, , key, left, right]) => ({
        key,
        run: () => wrap(left, right),
      })),
      markdown => {
        if (markdown !== sync.current().markdown) change({ markdown }, true)
      },
      pasteImage
    )
    cm.current = source.view
    return () => {
      source.destroy()
      cm.current = null
    }
  }, [visualMode])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!recovery) act(save)
      }
      if (
        e.key === 'Escape' &&
        !document.querySelector(':popover-open, :modal')
      ) {
        dismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [recovery, panel, media])
  function switchMode(next: Mode) {
    more.current?.hidePopover()
    if (next === 'preview') previousMode.current = mode
    expand([])
    setMode(next)
    if (next !== 'preview')
      requestAnimationFrame(() => cm.current?.requestMeasure())
  }
  async function publish() {
    setCopied(false)
    await sync.publish()
    showPanel(false)
  }
  const extras = (
    <>
      {formats.slice(6).map(formatButton)}
      <button
        className='icon undo'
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
        className='icon'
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
        className='icon'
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
    <main className='editor'>
      {expression && visual.current && (
        <ExpressionDialog
          view={visual.current}
          lang={lang}
          request={expression}
          close={() => editExpression(undefined)}
        />
      )}
      {imagePosition !== undefined && visual.current && (
        <ImageDetails
          view={visual.current}
          position={imagePosition}
          lang={lang}
          close={() => editImage(undefined)}
        />
      )}
      {insert && (
        <Insert
          view={cm.current}
          visual={visual.current}
          kind={insert}
          lang={lang}
          close={() => {
            setInsert(undefined)
          }}
        />
      )}
      <header className='row between' ref={header}>
        <div className='row editStatus'>
          <button
            aria-label={t('返回', 'Back')}
            className='icon'
            title={t('返回', 'Back')}
            disabled={busy || saving}
            onClick={close}
          >
            <ArrowLeft size={18} />
          </button>
          <small role='status'>{status}</small>
          {livePath && (
            <a href={livePath} target='_blank' rel='noreferrer'>
              {t('查看', 'View')} <ArrowUpRight size={13} aria-hidden />
            </a>
          )}
        </div>
        <div className='row'>
          <button
            className='icon'
            aria-label={
              mode === 'preview'
                ? t('继续写作', 'Resume editing')
                : t('预览', 'Preview')
            }
            title={
              mode === 'preview'
                ? t('继续写作', 'Resume editing')
                : t('预览', 'Preview')
            }
            onClick={() => {
              dismiss()
              switchMode(mode === 'preview' ? previousMode.current : 'preview')
            }}
          >
            {mode === 'preview' ? <PenLine size={16} /> : <Eye size={16} />}
          </button>
          <button
            className='icon'
            aria-label={t('更多', 'More')}
            title={t('更多', 'More')}
            popoverTarget='editor-options'
          >
            <Ellipsis size={17} />
          </button>
          <div
            className='editorOptions'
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
                className={'icon ' + id}
                onClick={() => {
                  if (matchMedia('(max-width: 760px)').matches) {
                    browse(false)
                    showPanel(false)
                  }
                  if (id !== 'split')
                    localStorage.setItem('inkheron.editor', id)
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
                  className='icon'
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
                className='icon'
                onClick={() => {
                  more.current?.hidePopover()
                  dismiss()
                  change(samplePosts[data.locale])
                  previousMode.current = 'live'
                  setMode('preview')
                }}
              >
                <BookOpen size={16} />
                {t('载入示例文章', 'Load sample post')}
              </button>
            )}
            <button
              className='icon'
              onClick={() => {
                more.current?.hidePopover()
                file.current?.click()
              }}
            >
              <FileInput size={16} />
              {t('导入 Markdown', 'Import Markdown')}
            </button>
            <button
              className='icon'
              onClick={() => {
                more.current?.hidePopover()
                downloadDraft(data)
              }}
            >
              <Download size={16} />
              {t('导出 Markdown', 'Export Markdown')}
            </button>
          </div>
          <button
            className='icon'
            aria-label={settingsLabel}
            ref={panelButton}
            title={settingsLabel}
            aria-expanded={panel}
            onClick={() => {
              showPanel(!panel)
              browse(false)
            }}
          >
            <Settings2 size={17} />
          </button>
          {publishLabel === null ? (
            livePath && (
              <button
                className='secondary copyAction'
                data-label={copyLabel}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      new URL(livePath, location.origin).href
                    )
                    setCopied(true)
                  } catch {
                    setError(
                      t(
                        '无法复制，请打开文章后复制地址。',
                        'Open the article and copy the address from your browser.'
                      )
                    )
                  }
                }}
              >
                <span>{copied ? t('已复制', 'Copied') : copyLabel}</span>
              </button>
            )
          ) : (
            <div className='publishActions'>
              <button
                className='primary'
                disabled={busy || !!recovery}
                onClick={() => act(publish)}
              >
                {publishLabel}
              </button>
              <button
                className='primary icon'
                aria-label={t('更改访问权限', 'Change visibility')}
                title={t('更改访问权限', 'Change visibility')}
                onClick={() => {
                  browse(false)
                  showPanel(true)
                  requestAnimationFrame(() => audience.current?.focus())
                }}
              >
                <ChevronDown size={15} />
              </button>
            </div>
          )}
        </div>
      </header>
      {sourceOnly && mode === 'write' && (
        <small className='notice'>
          {t(
            '为保留原文排版，已打开 Markdown 源码。',
            'Opened Markdown source to preserve the original formatting.'
          )}
        </small>
      )}
      {error && !panel && <p role='alert'>{error}</p>}
      {conflict && (
        <div className='row notice'>
          <button
            className='secondary'
            disabled={busy}
            onClick={() => act(compare)}
          >
            {t('比较云端版本', 'Compare server draft')}
          </button>
          <button onClick={() => downloadDraft(sync.current())}>
            {t('导出本地版本', 'Export local')}
          </button>
        </div>
      )}
      {recovery && (
        <div className='row notice'>
          {t('本机有未同步的草稿', 'Unsynced draft found')}
          {recovery.version !== data.version && (
            <details className='localCopy'>
              <summary>{t('本地版本', 'Local draft')}</summary>
              <strong>{recovery.title}</strong>
              <pre>{recovery.markdown}</pre>
            </details>
          )}
          <button
            onClick={() => {
              if (
                recovery.version !== data.version &&
                !confirm(
                  t(
                    '云端版本已更新。用本地内容替换云端草稿？',
                    'The server draft changed. Replace it with local edits?'
                  )
                )
              )
                return
              sync.loadLocal()
              expand([])
              replaceBody(recovery.markdown)
            }}
          >
            {t('载入本地版本', 'Load local')}
          </button>
          <button onClick={() => act(sync.discardLocal)}>
            {t('使用云端版本', 'Use server')}
          </button>
          <button onClick={() => downloadDraft(recovery)}>
            {t('导出本地版本', 'Export local')}
          </button>
        </div>
      )}
      <div className={'sheet ' + mode} ref={sheet} inert={!!recovery}>
        <textarea
          rows={1}
          className='title'
          aria-label={t('标题', 'Title')}
          placeholder={t('标题', 'Title')}
          value={data.title}
          onChange={e =>
            change({ title: e.target.value.replaceAll('\n', ' ') })
          }
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (mode !== 'preview') (visual.current ?? cm.current)?.focus()
            }
          }}
        />
        <div className='row editActions'>
          {showLanguage && (
            <span lang={data.locale}>
              {data.locale === 'en' ? 'EN' : '中文'}
            </span>
          )}
          {mode !== 'preview' && (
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
            </>
          )}
          {mode !== 'preview' && (
            <button
              ref={mediaButton}
              className='icon fileAction'
              aria-label={t('插入图片', 'Insert image')}
              title={t('插入图片', 'Insert image')}
              disabled={busy}
              aria-expanded={media}
              onClick={() => {
                showPanel(false)
                browse(!media)
              }}
            >
              <ImagePlus size={16} />
              <span>{t('图片', 'Image')}</span>
            </button>
          )}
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
                act(async () => change(fromMarkdown(await f.text())))
              e.target.value = ''
            }}
          />
        </div>
        {!!outline.length && mode !== 'preview' && (
          <nav className='stack outline'>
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
        <div className='panes'>
          <div
            className='source'
            lang={data.locale}
            ref={host}
            hidden={mode === 'preview'}
          />
          {(mode === 'split' || mode === 'preview') && (
            <MarkdownPreview
              lang={lang}
              locale={data.locale}
              markdown={data.markdown}
            />
          )}
        </div>
      </div>
      {media && (
        <aside className='panel stack'>
          <div className='row between'>
            <h2>{t('媒体库', 'Media')}</h2>
            <button
              className='icon'
              aria-label={t('关闭', 'Close')}
              ref={closePanel}
              onClick={dismiss}
            >
              <X size={16} />
            </button>
          </div>
          <Library
            lang={lang}
            insertFiles={files => {
              returnFocus.current = visual.current ?? cm.current
              browse(false)
              upload(files)
            }}
            choose={item => {
              browse(false)
              insertImage('/media/' + item.id, item.name)
              returnFocus.current = visual.current ?? cm.current
            }}
          />
        </aside>
      )}
      {panel && (
        <EditorSettings
          lang={lang}
          settingsLabel={settingsLabel}
          sync={sync}
          busy={busy}
          error={error}
          setError={setError}
          act={act}
          change={change}
          dismiss={dismiss}
          closePanel={closePanel}
          audience={audience}
        />
      )}
    </main>
  )
}
