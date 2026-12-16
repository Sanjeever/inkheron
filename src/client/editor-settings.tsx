import { useEffect, useState, useMemo, type Ref } from 'react'
import { X } from 'lucide-react'
import { slugify, type Draft, type Locale } from '../shared/content'
import { Select, words, visibilityLabels } from '../shared/ui'
import { api, explain } from './api'
import type { useDraftSync } from './draft-sync'
import { RevisionPreview, type Revision } from './revision'

type Snapshot = {
  id: string
  title: string
  version: number
  created_at: number
}

type Props = {
  lang: Locale
  settingsLabel: string
  sync: ReturnType<typeof useDraftSync>
  busy: boolean
  error: string
  setError: (message: string) => void
  act: (action: () => Promise<void>) => void
  change: (patch: Partial<Draft>) => void
  dismiss: () => void
  closePanel: Ref<HTMLButtonElement>
  audience: Ref<HTMLSelectElement>
}
export function EditorSettings({
  lang,
  settingsLabel,
  sync,
  busy,
  error,
  setError,
  act,
  change,
  dismiss,
  closePanel,
  audience,
}: Props) {
  const { data, meta, path, saving, recovery, conflict } = sync
  const t = words(lang)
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
  const savedDraft = data.version > 0
  useEffect(() => {
    if (!savedDraft) return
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
  }, [savedDraft, path, lang])
  return (
    <>
      <aside className='editor-panel'>
        <div className='editor-panel__header flex items-center justify-between gap-2.5'>
          <h2>{settingsLabel}</h2>
          <button
            className='button button--icon'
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
          <summary className='font-medium'>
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
            className='mt-2'
            value={data.slug}
            placeholder={slugify(data.title)}
            onChange={e => change({ slug: e.target.value })}
          />
        </details>
        {meta.path && (
          <button
            className='button button--secondary'
            disabled={busy || saving || !!recovery}
            onClick={() => act(sync.withdraw)}
          >
            {t('撤回发布', 'Withdraw')}
          </button>
        )}
        {history.length > 0 && (
          <details>
            <summary className='font-medium'>
              {t('历史版本', 'Revision history')} · {history.length}
            </summary>
            {history.map(h => (
              <button
                className='flex min-h-9 w-full justify-between'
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
    </>
  )
}
