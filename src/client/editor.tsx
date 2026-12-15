import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { set, del } from 'idb-keyval'
import { useBlocker } from '@tanstack/react-router'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxHighlighting } from '@codemirror/language'
import { classHighlighter } from '@lezer/highlight'
import { Compartment } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { cursorDocEnd, cursorDocStart, undo, redo } from '@codemirror/commands'
import { minimalSetup } from 'codemirror'
import {
  ArrowLeft,
  ArrowUpRight,
  Columns2,
  Download,
  Eye,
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
import { MarkdownPreview } from './markdown-preview'
import Library from './library'
import { api, explain } from './api'
import { downloadDraft, fromMarkdown } from './files'
import { liveMarkdown, formatLines } from './live-markdown'
import { Insert } from './insert'
import { RevisionPreview, type Revision } from './revision'
import { deriveReaderKey } from '../shared/reader-key'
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
  commentsEnabled: boolean
  showLanguage: boolean
}
type Mode = 'write' | 'live' | 'split' | 'preview'
export default function Editor({
  initial,
  local,
  lang,
  close,
  commentsEnabled,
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
  const [password, setPassword] = useState('')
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
  const [preferredMode, setMode] = useState<Mode>(() =>
    localStorage.getItem('inkheron.editor') === 'write' ? 'write' : 'live'
  )
  const sheet = useRef<HTMLDivElement>(null)
  const [canSplit, allowSplit] = useState(false)
  const mode = preferredMode === 'split' && !canSplit ? 'write' : preferredMode
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      allowSplit(entry.borderBoxSize[0].inlineSize > 760)
    })
    observer.observe(sheet.current!, { box: 'border-box' })
    return () => observer.disconnect()
  }, [])
  const [formatting] = useState(() => new Compartment())
  const [panel, showPanel] = useState(false)
  const [media, browse] = useState(false)
  const closePanel = useRef<HTMLButtonElement>(null)
  const panelButton = useRef<HTMLButtonElement>(null)
  const mediaButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLButtonElement | EditorView | null>(null)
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
  function wrap(view: EditorView, left: string, right: string) {
    if (left === 'link' || left === 'table') {
      setInsert(left)
      return true
    }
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
    if (
      !fromView &&
      patch.markdown !== undefined &&
      cm.current &&
      cm.current.state.doc.toString() !== patch.markdown
    ) {
      cm.current.dispatch({
        changes: {
          from: 0,
          to: cm.current.state.doc.length,
          insert: patch.markdown,
        },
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
    setPassword('')
    resolve(false)
    showPanel(false)
    const view = cm.current!
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: server.markdown },
    })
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
    const view = cm.current
    if (view)
      view.dispatch(
        view.state.replaceSelection(
          '![' +
            blob.name.replaceAll('[', '').replaceAll(']', '') +
            '](' +
            url +
            ')'
        )
      )
  }
  function upload(files: File[]) {
    act(async () => {
      for (const file of files) await sendImage(file)
    })
  }
  const pasteImage = useEffectEvent(upload)
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: data.markdown,
      extensions: [
        formatting.of(mode === 'live' ? liveMarkdown : []),
        keymap.of([
          { key: 'Ctrl-End', run: cursorDocEnd },
          { key: 'Ctrl-Home', run: cursorDocStart },
          ...[...formats, ...advancedFormats].map(([, , key, left, right]) => ({
            key,
            run: (view: EditorView) => wrap(view, left, right),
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
          click(event, editor) {
            const row = (event.target as HTMLElement).closest('.live-row')
            if (!row) return false
            editor.dispatch({ selection: { anchor: editor.posAtDOM(row) } })
            setInsert('table')
            return true
          },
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
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!recovery) act(save)
      }
      if (e.key === 'Escape') {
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
    if (next === 'live' || next === 'write')
      localStorage.setItem('inkheron.editor', next)
    cm.current?.dispatch({
      effects: formatting.reconfigure(next === 'live' ? liveMarkdown : []),
    })
    setMode(next)
    if (next !== 'preview')
      requestAnimationFrame(() => cm.current?.requestMeasure())
  }
  async function publish() {
    if (
      visibility === 'password' &&
      ((password && password.length < 8) ||
        (!password && meta.visibility !== 'password'))
    ) {
      browse(false)
      showPanel(true)
      throw new Error('reader_required')
    }
    await save()
    const saved = current.current
    if (saved !== lastStored.current) throw new Error('conflict')
    await api(path + '/publish', 'POST', {
      version: saved.version,
      visibility: saved.draft_visibility,
      reader_key:
        saved.draft_visibility === 'password' && password
          ? await deriveReaderKey(password, crypto.randomUUID())
          : undefined,
      published_at: saved.draft_publish_at ?? undefined,
    })
    const latest = await api<Entry>(path)
    setMeta(latest)
    if (saved === current.current && latest.version === saved.version) {
      const published = draft.parse(latest)
      current.current = lastStored.current = published
      update(published)
    }
    setPassword('')
    showPanel(false)
  }
  return (
    <main className='editor'>
      {insert && (
        <Insert
          view={cm.current!}
          kind={insert}
          lang={lang}
          close={() => {
            setInsert(undefined)
          }}
        />
      )}
      <header className='row between'>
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
          {meta.path &&
            meta.published_at! <= Date.now() &&
            meta.visibility !== 'private' && (
              <a href={meta.path} target='_blank' rel='noreferrer'>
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
                ['live', NotebookPen, t('即时渲染', 'Live preview')],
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
                    wrap(cm.current!, left, right)
                  }}
                >
                  <Icon size={16} />
                  {name}
                </button>
              ))}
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
        </div>
      </header>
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
              if (mode !== 'preview') cm.current?.focus()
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
              {formats.map(([Icon, name, key, left, right]) => (
                <button
                  key={name}
                  className='icon'
                  title={name + ' · ' + key.replace('Mod', 'Ctrl/⌘')}
                  aria-label={name}
                  onClick={() => wrap(cm.current!, left, right)}
                >
                  <Icon size={16} />
                </button>
              ))}
              <button
                className='icon undo'
                aria-label={t('撤销', 'Undo')}
                title={t('撤销', 'Undo') + ' · Ctrl/⌘ Z'}
                onClick={() => undo(cm.current!)}
              >
                <Undo size={16} />
              </button>
              <button
                className='icon'
                aria-label={t('重做', 'Redo')}
                title={t('重做', 'Redo') + ' · Ctrl/⌘ Shift Z'}
                onClick={() => redo(cm.current!)}
              >
                <Redo size={16} />
              </button>
              <button
                className='icon'
                aria-label={t('大纲', 'Outline')}
                title={t('大纲', 'Outline')}
                aria-expanded={!!outline.length}
                onClick={() => {
                  if (outline.length) return expand([])
                  const headings: typeof outline = []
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
                    headings.length
                      ? headings
                      : [{ line: 0, text: t('文首', 'Top') }]
                  )
                }}
              >
                <ListTree size={16} />
              </button>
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
          <div className='source' ref={host} hidden={mode === 'preview'} />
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
              returnFocus.current = cm.current
              browse(false)
              upload(files)
            }}
            choose={item => {
              browse(false)
              cm.current!.dispatch(
                cm.current!.state.replaceSelection(
                  '![](/media/' + item.id + ')'
                )
              )
              returnFocus.current = cm.current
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
            {data.kind === 'page'
              ? t('页面地址', 'Page address')
              : t('文章地址', 'Post address')}
            <input
              value={data.slug}
              placeholder={slugify(data.title)}
              onChange={e => change({ slug: e.target.value })}
            />
          </label>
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
              value={visibility}
              onChange={e => {
                setPassword('')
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
          {visibility === 'password' && (
            <label className='row'>
              <input
                type='checkbox'
                checked={data.draft_password_listed === 1}
                onChange={e =>
                  change({ draft_password_listed: e.target.checked ? 1 : 0 })
                }
              />
              {t('公开列出', 'List publicly')}
            </label>
          )}
          {commentsEnabled && (
            <label className='row'>
              <input
                type='checkbox'
                disabled={busy}
                checked={meta.comments_open !== 0}
                onChange={e => {
                  const enabled = e.target.checked
                  act(async () => {
                    await save()
                    await api('moderation', 'POST', {
                      action: 'configure',
                      enabled,
                      translation_id: data.id,
                    })
                    setMeta(await api<Entry>(path))
                  })
                }}
              />
              {t('允许评论', 'Allow comments')}
            </label>
          )}
          {visibility === 'password' && (
            <label>
              {t('阅读密码', 'Reading password')}
              <input
                type='password'
                autoComplete='new-password'
                minLength={8}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={
                  meta.visibility === 'password'
                    ? t('留空保留原密码', 'Leave blank to keep password')
                    : t('至少 8 个字符', 'At least 8 characters')
                }
              />
            </label>
          )}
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
          <div className='row'>
            <button
              className='secondary'
              disabled={busy || !!recovery}
              onClick={() => act(save)}
            >
              {t('保存草稿', 'Save draft')}
            </button>
            {meta.path && (
              <button
                className='secondary'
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
          </div>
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
