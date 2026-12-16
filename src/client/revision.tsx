import { useEffect, useRef } from 'react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { MarkdownPreview } from './markdown-preview'
export type Revision = Pick<
  Draft,
  'title' | 'description' | 'tags' | 'markdown'
>

export function RevisionPreview({
  lang,
  locale,
  draft,
  revision,
  version,
  cancel,
  apply,
}: {
  lang: Locale
  locale: Locale
  draft: Revision
  revision: Revision
  version: number
  cancel: () => void
  apply: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = words(lang)
  const same =
    revision.title === draft.title &&
    revision.description === draft.description &&
    revision.tags === draft.tags &&
    revision.markdown === draft.markdown
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      className='revision m-auto max-h-[86dvh] w-[min(960px,94vw)] flex-col open:flex'
      ref={dialog}
      aria-labelledby='revision-title'
      aria-describedby='revision-direction'
      onCancel={cancel}
      onKeyDown={e => {
        if (e.key === 'Escape') e.stopPropagation()
      }}
    >
      <div className='grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-(--inset) py-4'>
        <h2 id='revision-title'>{t('历史版本', 'Revision history')}</h2>
        <small className='col-start-1' id='revision-direction'>
          v{version}
        </small>
      </div>
      <div
        className='flex flex-col gap-[17px] overflow-auto overscroll-contain px-[clamp(18px,6vw,80px)] py-(--inset) wrap-anywhere'
        tabIndex={0}
      >
        <h2>{revision.title}</h2>
        {revision.description && <p>{revision.description}</p>}
        {revision.tags && <small>{revision.tags}</small>}
        <MarkdownPreview
          lang={lang}
          locale={locale}
          markdown={revision.markdown}
        />
      </div>
      <div className='flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-(--inset) py-4'>
        {same && (
          <small className='mr-auto'>
            {t('与当前草稿一致。', 'This matches the current draft.')}
          </small>
        )}
        <button onClick={cancel} className='button button--secondary'>
          {t('取消', 'Cancel')}
        </button>
        <button
          onClick={apply}
          className='button button--primary'
          disabled={same}
        >
          {t(`将 v${version} 载入草稿`, `Load v${version} into draft`)}
        </button>
      </div>
    </dialog>
  )
}
