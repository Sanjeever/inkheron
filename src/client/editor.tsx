import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { TextSelection } from 'prosemirror-state'
import { set, del } from 'idb-keyval'
import { useBlocker } from '@tanstack/react-router'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxHighlighting } from '@codemirror/language'
import { classHighlighter } from '@lezer/highlight'
import { EditorView, keymap } from '@codemirror/view'
import { cursorDocEnd, cursorDocStart, undo, redo } from '@codemirror/commands'
import { minimalSetup } from 'codemirror'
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
import {
  draft,
  slugify,
  type Draft,
  type Entry,
  type Locale,
} from '../shared/content'
import { Select, words, visibilityLabels } from '../shared/ui'
import { samplePosts } from '../shared/samples'
import { MarkdownPreview } from './markdown-preview'
import Library from './library'
import { api, explain } from './api'
import { downloadDraft, fromMarkdown } from './files'
import { formatLines } from './source-format'
import { visualDocument, visualSchema } from './visual-document'
import { openVisual, formatVisual, type Expression } from './visual-editor'
import { ExpressionDialog } from './expression-dialog'
import { ImageDetails } from './image-details'
import { Insert } from './insert'
import { RevisionPreview, type Revision } from './revision'
import 'katex/dist/katex.min.css'

type Snapshot = {
  id: string
  title: string
  version: number
  created_at: number
}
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
  const [data, update] = useState(() => draft.parse(initial))
  const settingsLabel =
    data.kind === 'page'
      ? t('页面设置', 'Page settings')
      : t('文章设置', 'Post settings')
  const [meta, setMeta] = useState(initial as Partial<Entry>)
  const visibility = data.draft_visibility
  const date = useMemo(() => {
    if (data.draft_publish_at === null) return ''
    const when = new Date(data.draft_publish_at)
    return new Date(when.getTime() - when.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
  }, [data.draft_publish_at])
  const [history, setHistory] = useState<Snapshot[]>([])
  const [selected, setSelected] = useState<{
    version: number
    revision: Revision
  }>()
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
  const [error, setError] = useState('')
  const [saving, mark] = useState(false)
  const [busy, lock] = useState(false)
  const [changed, dirty] = useState(
    initial.version === 0 && !!(local || initial.markdown)
  )
  const [onDevice, markOnDevice] = useState(!!local)
  const [copied, setCopied] = useState(false)
  const copyLabel = t('复制链接', 'Copy link')
  const published =
    !changed && !!meta.path && meta.published_version === data.version
  const livePath =
    meta.path &&
    meta.published_at! <= Date.now() &&
    meta.visibility !== 'private'
      ? meta.path
      : null
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  async function storeLocal(value: Draft) {
    await set(key, value)
    if (current.current === value) markOnDevice(true)
  }
  const [recovery, recover] = useState(initial.version > 0 ? local : undefined)
  const [conflict, resolve] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const cm = useRef<EditorView | null>(null)
  const current = useRef(data)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const key = 'draft:' + data.id
  const lastStored = useRef(data)
  const file = useRef<HTMLInputElement>(null)
  const more = useRef<HTMLDivElement>(null)
  const previousMode = useRef<Mode>('live')
  const visualMode =
    mode === 'live' || (mode === 'preview' && previousMode.current === 'live')
  const [outline, expand] = useState<{ line: number; text: string }[]>([])
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: async () => {
      if (busy || saving) return true
      if (!changed || recovery) return false
      try {
        await save()
        return lastStored.current !== current.current
      } catch (e) {
        setError(explain(lang, e))
        return true
      }
    },
  })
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
    const view = cm.current!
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
  const path = 'posts/' + data.id
  const savedDraft = data.version > 0
  useEffect(() => {
    if (!panel || !savedDraft) return
    let current = true
    api<Snapshot[]>(path + '/history')
      .then(rows => {
        if (current) setHistory(rows)
      })
      .catch(error => {
        if (current) setError(explain(lang, error))
      })
    return () => {
      current = false
    }
  }, [panel, savedDraft, path, lang])
  function change(patch: Partial<Draft>, fromView = false) {
    expand([])
    const next = { ...current.current, ...patch }
    current.current = next
    update(next)
    markOnDevice(false)
    dirty(true)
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
    const latest = await api<Entry>(path)
    const local = current.current
    await set(key, local)
    const server = draft.parse(latest)
    recover(local)
    current.current = server
    lastStored.current = server
    update(server)
    dirty(false)
    setMeta(latest)
    resolve(false)
    showPanel(false)
    replaceBody(server.markdown)
  }
  function save() {
    const pending = queue.current.then(async () => {
      if (recovery) throw new Error('conflict')
      const value = current.current
      if (lastStored.current === value && value.version > 0) return
      mark(true)
      try {
        await storeLocal(value)
        if (!navigator.onLine) throw new Error('offline')
        const result = await api<{ version: number }>('posts', 'PUT', value)
        const untouched = current.current === value
        current.current = { ...current.current, version: result.version }
        update(current.current)
        if (untouched) {
          lastStored.current = current.current
          dirty(false)
          await del(key)
        } else await storeLocal(current.current)
        setError('')
      } catch (error) {
        if (
          value.version &&
          error instanceof Error &&
          error.message === 'conflict'
        ) {
          resolve(true)
          showPanel(false)
        }
        throw error
      } finally {
        mark(false)
      }
    })
    queue.current = pending.catch(e => setError(explain(lang, e)))
    return pending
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
      const doc = visualDocument(current.current.markdown)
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
          if (markdown !== current.current.markdown) change({ markdown }, true)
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
    const view = new EditorView({
      parent: host.current!,
      doc: current.current.markdown,
      extensions: [
        keymap.of([
          { key: 'Ctrl-End', run: cursorDocEnd },
          { key: 'Ctrl-Home', run: cursorDocStart },
          ...[...formats, ...advancedFormats].map(([, , key, left, right]) => ({
            key,
            run: () => wrap(left, right),
          })),
        ]),
        minimalSetup,
        syntaxHighlighting(classHighlighter),
        markdown({ base: markdownLanguage }),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Markdown' }),
        EditorView.updateListener.of(event => {
          if (event.docChanged) {
            const markdown = event.state.doc.toString()
            if (markdown !== current.current.markdown)
              change({ markdown }, true)
          }
        }),
        EditorView.domEventHandlers({
          paste(e) {
            if (!e.clipboardData?.files.length) return false
            e.preventDefault()
            pasteImage(Array.from(e.clipboardData.files))
            return true
          },
          drop(e, view) {
            if (!e.dataTransfer?.files.length) return false
            e.preventDefault()
            const anchor = view.posAtCoords({ x: e.clientX, y: e.clientY })
            if (anchor !== null) view.dispatch({ selection: { anchor } })
            pasteImage(Array.from(e.dataTransfer.files))
            return true
          },
        }),
      ],
    })
    cm.current = view
    const cursor = 'cursor:' + initial.id
    const pos = Number(sessionStorage.getItem(cursor))
    if (pos > 0 && pos <= view.state.doc.length)
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
    const remember = () =>
      sessionStorage.setItem(cursor, String(view.state.selection.main.head))
    window.addEventListener('pagehide', remember)
    return () => {
      remember()
      window.removeEventListener('pagehide', remember)
      view.destroy()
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
  useEffect(() => {
    if (!changed || recovery) return
    const store = () =>
      storeLocal(current.current).catch(() =>
        setError(explain(lang, new Error('local')))
      )
    const local = setTimeout(store, 300)
    const cloud = conflict ? undefined : setTimeout(() => act(save), 5000)
    window.addEventListener('pagehide', store)
    return () => {
      clearTimeout(local)
      clearTimeout(cloud)
      window.removeEventListener('pagehide', store)
    }
  }, [changed, data, recovery, conflict])
  useEffect(() => {
    if (!changed || recovery || conflict) return
    const sync = () => {
      if (navigator.onLine) act(save)
    }
    const interval = setInterval(sync, 30000)
    window.addEventListener('online', sync)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', sync)
    }
  }, [changed, recovery, conflict])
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
    await save()
    const saved = current.current
    if (saved !== lastStored.current) throw new Error('conflict')
    await api(path + '/publish', 'POST', {
      version: saved.version,
      visibility: saved.draft_visibility,
      published_at: saved.draft_publish_at ?? undefined,
    })
    const latest = await api<Entry>(path)
    setMeta(latest)
    if (saved === current.current && latest.version === saved.version) {
      const published = draft.parse(latest)
      current.current = lastStored.current = published
      update(published)
    }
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
          <small role='status'>
            {saving
              ? t('同步中', 'Syncing')
              : changed
                ? onDevice
                  ? t('已保存在此设备', 'Saved on this device')
                  : t('保存中…', 'Saving…')
                : meta.path && meta.published_version === data.version
                  ? meta.published_at! > Date.now()
                    ? t('定时', 'Scheduled')
                    : meta.visibility === 'private'
                      ? t('仅自己可见', 'Only me')
                      : t('已发布', 'Published')
                  : data.version
                    ? meta.path
                      ? t(
                          '修改已保存，尚未发布',
                          'Changes saved, not published'
                        )
                      : t('草稿已保存', 'Draft saved')
                    : t('草稿', 'Draft')}
          </small>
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
            {!savedDraft && !changed && data.kind === 'post' && (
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
          {published ? (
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
                {visibility === 'private' &&
                (data.draft_publish_at === null ||
                  data.draft_publish_at <= Date.now()) ? (
                  t('保存为仅自己可见', 'Save privately')
                ) : (
                  <>
                    {' '}
                    {data.draft_publish_at !== null &&
                    data.draft_publish_at > Date.now()
                      ? t('定时发布', 'Schedule')
                      : meta.path
                        ? t('发布修改', 'Publish changes')
                        : t('发布', 'Publish')}
                    {' · '}
                    {visibilityLabels(lang)[visibility]}
                  </>
                )}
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
          <button onClick={() => downloadDraft(current.current)}>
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
              change({ ...recovery, version: data.version })
              recover(undefined)
            }}
          >
            {t('载入本地版本', 'Load local')}
          </button>
          <button
            onClick={() =>
              act(async () => {
                await del(key)
                recover(undefined)
              })
            }
          >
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
        <aside className='panel stack'>
          <div className='row between'>
            <h2>{settingsLabel}</h2>
            <button
              className='icon'
              aria-label={t('关闭', 'Close')}
              ref={closePanel}
              onClick={dismiss}
            >
              <X size={16} />
            </button>
          </div>
          {error && <p role='alert'>{error}</p>}
          <label>
            {t('摘要', 'Description')}
            <textarea
              value={data.description}
              onChange={e => change({ description: e.target.value })}
            />
          </label>
          <label>
            {t('标签', 'Tags')}
            <input
              value={data.tags}
              onChange={e => change({ tags: e.target.value })}
            />
          </label>
          <label>
            {t('访问权限', 'Visibility')}
            <Select
              ref={audience}
              value={visibility}
              onChange={e => {
                change({
                  draft_visibility: e.target.value as Draft['draft_visibility'],
                })
              }}
            >
              {Object.entries(visibilityLabels(lang)).map(([key, title]) => (
                <option value={key} key={key}>
                  {title}
                </option>
              ))}
            </Select>
          </label>
          <label>
            {t('发布时间（本机时区）', 'Publish at (local time)')}
            <input
              type='datetime-local'
              value={date}
              onChange={e =>
                change({
                  draft_publish_at: e.target.value
                    ? new Date(e.target.value).getTime()
                    : null,
                })
              }
            />
          </label>
          <details>
            <summary>
              {data.kind === 'page'
                ? t('页面地址', 'Page address')
                : t('文章地址', 'Post address')}
            </summary>
            <input
              aria-label={
                data.kind === 'page'
                  ? t('页面地址', 'Page address')
                  : t('文章地址', 'Post address')
              }
              value={data.slug}
              placeholder={slugify(data.title)}
              onChange={e => change({ slug: e.target.value })}
            />
          </details>
          {meta.path && (
            <button
              className='secondary'
              disabled={busy || saving || !!recovery}
              onClick={() =>
                act(async () => {
                  await api(path + '/withdraw', 'POST')
                  setMeta(await api<Entry>(path))
                })
              }
            >
              {t('撤回发布', 'Withdraw')}
            </button>
          )}
          {history.length > 0 && (
            <details>
              <summary>
                {t('历史版本', 'Revision history')} · {history.length}
              </summary>
              {history.map(h => (
                <button
                  key={h.id}
                  disabled={busy || !!recovery}
                  onClick={() =>
                    act(async () => {
                      const revision = await api<Revision>(path + '/' + h.id)
                      setSelected({ version: h.version, revision })
                    })
                  }
                >
                  <span>{new Date(h.created_at).toLocaleString(lang)}</span>
                  <small>v{h.version}</small>
                </button>
              ))}
            </details>
          )}
        </aside>
      )}
      {selected && !recovery && !conflict && (
        <RevisionPreview
          lang={lang}
          locale={data.locale}
          draft={data}
          {...selected}
          cancel={() => setSelected(undefined)}
          apply={() => {
            change(selected.revision)
            setSelected(undefined)
            dismiss()
          }}
        />
      )}
    </main>
  )
}
