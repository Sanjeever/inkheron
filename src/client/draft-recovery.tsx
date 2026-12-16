import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import type { useDraftSync } from './draft-sync'
import { downloadDraft } from './files'

type Props = {
  lang: Locale
  busy: boolean
  sync: ReturnType<typeof useDraftSync>
  act: (action: () => Promise<void>) => void
  compare: () => Promise<void>
  replaceBody: (markdown: string) => void
}
export function DraftRecovery({
  lang,
  busy,
  sync,
  act,
  compare,
  replaceBody,
}: Props) {
  const { data, recovery, conflict } = sync
  const t = words(lang)
  return (
    <>
      {conflict && (
        <div className='editor__notice flex items-center gap-2.5'>
          <button
            className='button button--secondary'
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
        <div className='editor__notice flex items-center gap-2.5'>
          {t('本机有未同步的草稿', 'Unsynced draft found')}
          {recovery.version !== data.version && (
            <details className='editor__local-copy max-h-[30vh] basis-full overflow-auto text-left'>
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
    </>
  )
}
