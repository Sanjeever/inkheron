import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { revisionDiff, type DiffLine } from './revision-diff'

const rows = {
  added: { Row: 'ins', sign: '+' },
  removed: { Row: 'del', sign: '−' },
  context: { Row: 'div', sign: '' },
} as const

export type Revision = Pick<
  Draft,
  'title' | 'description' | 'tags' | 'markdown'
>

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
  const [collapsed, setCollapsed] = useState(true)
  const t = words(lang)
  const body = useMemo(
    () => revisionDiff(revision.markdown, draft.markdown, collapsed),
    [draft.markdown, revision.markdown, collapsed]
  )
  const fields = {
    title: t('标题', 'Title'),
    description: t('摘要', 'Description'),
    tags: t('标签', 'Tags'),
  }
  const keys = (Object.keys(fields) as Array<keyof typeof fields>).filter(
    k => draft[k] !== revision[k]
  )
  const bodyChanged = revision.markdown !== draft.markdown
  const same = !keys.length && !bodyChanged
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  function renderLine(
    { kind, oldLine, newLine, text }: DiffLine,
    index: number
  ) {
    if (kind === 'marker')
      return (
        <div key={index} className='revisionMarker'>
          {t('文件末尾无换行', 'No newline at end of file')}
        </div>
      )
    const { Row, sign } = rows[kind]
    return (
      <Row key={index} className='revisionLine'>
        <span aria-hidden>{oldLine}</span>
        <span aria-hidden>{newLine}</span>
        <span>{sign}</span>
        <pre>{text}</pre>
      </Row>
    )
  }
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
      aria-describedby='compare-direction'
      onCancel={cancel}
      onKeyDown={e => {
        if (e.key === 'Escape') e.stopPropagation()
      }}
    >
      <div className='revisionHead row between'>
        <div>
          <h2 id='compare-title'>{t('版本对比', 'Compare revision')}</h2>
          <small id='compare-direction'>
            v{version} → {t('当前草稿', 'Current draft')}
          </small>
        </div>
        {body && body.hunks.length > 0 && (
          <div className='revisionStats row'>
            <span className='sr-only'>
              {t('正文增删行数', 'Body line changes')}
            </span>
            <span>+{body.added}</span>
            <span>−{body.removed}</span>
          </div>
        )}
      </div>
      {bodyChanged && (body || !collapsed) && (
        <div className='revisionTools row between'>
          <label className='row'>
            <input
              type='checkbox'
              checked={collapsed}
              onChange={e => setCollapsed(e.target.checked)}
            />
            {t('收起未更改的片段', 'Collapse unchanged sections')}
          </label>
        </div>
      )}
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
        {bodyChanged && (
          <section>
            <h3>{t('正文', 'Body')}</h3>
            {body ? (
              <div className='revisionLines'>
                {body.hunks.map(({ omittedBefore, lines }, i) => (
                  <Fragment key={i}>
                    {omittedBefore > 0 && (
                      <div className='revisionGap'>
                        {t(
                          `省略 ${omittedBefore} 行`,
                          omittedBefore === 1
                            ? '1 line omitted'
                            : `${omittedBefore} lines omitted`
                        )}
                      </div>
                    )}
                    {lines.map(renderLine)}
                  </Fragment>
                ))}
              </div>
            ) : (
              <>
                <p className='revisionGap'>
                  {t(
                    '改动范围较大，已按全文替换展示。',
                    'Large change shown as a full replacement.'
                  )}
                </p>
                {pair(revision.markdown, draft.markdown)}
              </>
            )}
          </section>
        )}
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
