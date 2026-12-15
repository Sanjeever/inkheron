import { useEffect, useMemo, useRef } from 'react'
import { diffLines } from 'diff'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'

export type Revision = Pick<
  Draft,
  'title' | 'description' | 'tags' | 'markdown'
>

function changes(from: string, to: string) {
  // 超大范围重写时以整段替换展示，限制逐行比较的时间和内存。
  const lines = diffLines(from, to, { timeout: 80, maxEditLength: 2000 })
  if (!lines) return [{ line: 1, removed: from, added: to }]
  const blocks: { line: number; removed: string; added: string }[] = []
  let line = 1
  for (const [i, part] of lines.entries()) {
    if (part.removed) {
      blocks.push({ line, removed: part.value, added: '' })
    } else if (part.added) {
      if (lines[i - 1]?.removed) blocks[blocks.length - 1].added = part.value
      else blocks.push({ line, removed: '', added: part.value })
    }
    if (!part.added) line += part.count
  }
  return blocks
}

export function RevisionPreview({
  lang,
  draft,
  revision,
  version,
  cancel,
  apply,
}: {
  lang: Locale
  draft: Revision
  revision: Revision
  version: number
  cancel: () => void
  apply: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = words(lang)
  const body = useMemo(
    () => changes(revision.markdown, draft.markdown),
    [draft.markdown, revision.markdown]
  )
  const fields = {
    title: t('标题', 'Title'),
    description: t('摘要', 'Description'),
    tags: t('标签', 'Tags'),
  }
  const keys = (Object.keys(fields) as Array<keyof typeof fields>).filter(
    k => draft[k] !== revision[k]
  )
  const same = !keys.length && !body.length
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  function pair(removed: string, added: string) {
    return (
      <>
        {removed && (
          <del>
            <span>−</span>
            <pre>{removed}</pre>
          </del>
        )}
        {added && (
          <ins>
            <span>+</span>
            <pre>{added}</pre>
          </ins>
        )}
      </>
    )
  }
  return (
    <dialog
      className='revision'
      ref={dialog}
      aria-labelledby='compare-title'
      onCancel={cancel}
      onKeyDown={e => {
        if (e.key === 'Escape') e.stopPropagation()
      }}
    >
      <div className='revisionHead'>
        <h2 id='compare-title'>{t('版本对比', 'Compare revision')}</h2>
        <small>
          v{version} → {t('当前草稿', 'Current draft')}
        </small>
      </div>
      <div className='revisionBody' tabIndex={0}>
        {same && (
          <p>{t('与当前草稿一致。', 'This matches the current draft.')}</p>
        )}
        {keys.map(k => (
          <section key={k}>
            <h3>{fields[k]}</h3>
            {pair(revision[k], draft[k])}
          </section>
        ))}
        {body.map(({ line, removed, added }) => (
          <section key={line}>
            <h3>{t('正文 · 第 ' + line + ' 行', 'Body · Line ' + line)}</h3>
            {pair(removed, added)}
          </section>
        ))}
      </div>
      <div className='revisionActions row'>
        <button onClick={cancel} className='secondary'>
          {t('取消', 'Cancel')}
        </button>
        <button onClick={apply} className='primary' disabled={same}>
          {t(`将 v${version} 载入草稿`, `Load v${version} into draft`)}
        </button>
      </div>
    </dialog>
  )
}
