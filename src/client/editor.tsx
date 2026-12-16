import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { EditorView } from '@codemirror/view'
import { X } from 'lucide-react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { samplePosts } from '../shared/samples'
import { MarkdownPreview } from './markdown-preview'
import Library from './library'
import { api, explain } from './api'
import { useDraftSync } from './draft-sync'
import { EditorHeader } from './editor-header'
import { fromMarkdown } from './files'
import { EditorToolbar, editorFormats } from './editor-toolbar'
import { EditorOptions, type Mode } from './editor-options'
import { DraftRecovery } from './draft-recovery'
import { formatSource } from './source-format'
import { openSource } from './source-editor'
import { EditorSettings } from './editor-settings'
import { visualDocument, visualSchema } from './visual-document'
import { openVisual, formatVisual, type Expression } from './visual-editor'
import { ExpressionDialog } from './expression-dialog'
import { ImageDetails } from './image-details'
import { Insert } from './insert'
import '../styles/editor.css'
import '../styles/editor-panels.css'
import 'katex/dist/katex.min.css'

type Props = {
  initial: Draft
  local?: Draft
  lang: Locale
  close: () => void
  showLanguage: boolean
}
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
  const { data, meta, changed, recovery, conflict, save } = sync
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
  const host = useRef<HTMLDivElement>(null)
  const cm = useRef<EditorView | null>(null)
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
  const { formats, advancedFormats } = useMemo(
    () => editorFormats(lang),
    [lang]
  )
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
    if (next !== 'preview' && matchMedia('(max-width: 760px)').matches) {
      browse(false)
      showPanel(false)
    }
    if (next === 'preview') previousMode.current = mode
    expand([])
    setMode(next)
    if (next !== 'preview')
      requestAnimationFrame(() => cm.current?.requestMeasure())
  }
  async function publish() {
    await sync.publish()
    showPanel(false)
  }
  return (
    <main className='editor flex min-h-dvh flex-col'>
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
      <EditorHeader
        lang={lang}
        sync={sync}
        busy={busy}
        close={close}
        header={header}
        panelButton={panelButton}
        panel={panel}
        settingsLabel={settingsLabel}
        onSettings={(open, focusVisibility) => {
          showPanel(open)
          browse(false)
          if (focusVisibility)
            requestAnimationFrame(() => audience.current?.focus())
        }}
        publish={() => act(publish)}
        setError={setError}
      >
        <EditorOptions
          lang={lang}
          data={data}
          changed={changed}
          mode={mode}
          canSplit={canSplit}
          advancedFormats={advancedFormats}
          wrap={wrap}
          dismiss={dismiss}
          resume={() => switchMode(previousMode.current)}
          switchMode={switchMode}
          loadSample={() => {
            change(samplePosts[data.locale])
            previousMode.current = 'live'
            setMode('preview')
          }}
          importFile={file =>
            act(async () => change(fromMarkdown(await file.text())))
          }
        />
      </EditorHeader>
      {sourceOnly && mode === 'write' && (
        <small className='editor__notice'>
          {t(
            '为保留原文排版，已打开 Markdown 源码。',
            'Opened Markdown source to preserve the original formatting.'
          )}
        </small>
      )}
      {error && !panel && <p role='alert'>{error}</p>}
      {(conflict || recovery) && (
        <DraftRecovery
          lang={lang}
          sync={sync}
          busy={busy}
          act={act}
          compare={compare}
          replaceBody={markdown => {
            expand([])
            replaceBody(markdown)
          }}
        />
      )}
      <div
        className='editor__sheet @container mx-auto flex w-full max-w-[820px] flex-1 flex-col px-7.5 pt-[clamp(20px,5vh,54px)] pb-6 data-[mode=split]:max-w-[1580px]'
        data-mode={mode}
        ref={sheet}
        inert={!!recovery}
      >
        <textarea
          rows={1}
          className='editor__title field-sizing-content min-h-[1.35em] flex-none resize-none overflow-hidden rounded-none border-0 p-0 pb-[0.1em] text-[clamp(27px,3vw,38px)] leading-[1.35] font-[590] tracking-[-0.03em] shadow-none'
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
        <EditorToolbar
          lang={lang}
          data={data}
          showLanguage={showLanguage}
          preview={mode === 'preview'}
          compact={compact}
          formats={formats}
          wrap={wrap}
          visual={visual}
          cm={cm}
          outline={outline}
          expand={expand}
          busy={busy}
          media={media}
          mediaButton={mediaButton}
          toggleMedia={() => {
            showPanel(false)
            browse(!media)
          }}
        />
        <div className='editor__panes flex min-w-0 flex-1 flex-col'>
          <div
            className='flex min-w-0 flex-1 flex-col'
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
        <aside className='editor-panel'>
          <div className='editor-panel__header flex items-center justify-between gap-2.5'>
            <h2>{t('媒体库', 'Media')}</h2>
            <button
              className='button button--icon'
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
