import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsDownUp, Columns2, Rows2 } from 'lucide-react'
import type { Draft, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { MarkdownPreview } from './markdown-preview'
import { revisionDiff, splitLines, type DiffLine } from './revision-diff'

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
  const [collapsed, setCollapsed] = useState(true)
  const [split, setSplit] = useState(false)
  const [compare, setCompare] = useState(false)
  const t = words(lang)
  const collapseLabel = t('收起未更改的片段', 'Collapse unchanged sections')
  const body = useMemo(
    () =>
      compare
        ? revisionDiff(revision.markdown, draft.markdown, collapsed)
        : null,
    [compare, draft.markdown, revision.markdown, collapsed]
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
    line: DiffLine | null,
    index: number,
    side?: 'left' | 'right'
  ) {
    if (!line) return <div key={index} className='revisionBlank' aria-hidden />
    const { kind, oldLine, newLine, text } = line
    const { Row, sign } = rows[kind]
    return (
      <Row key={index} className='revisionLine'>
        {side !== 'right' && <span aria-hidden>{oldLine}</span>}
        {side !== 'left' && <span aria-hidden>{newLine}</span>}
        <span>{sign}</span>
        <pre>{text}</pre>
        {line.noNewline && (
          <div className='revisionMarker'>
            {t('文件末尾无换行', 'No newline at end of file')}
          </div>
        )}
      </Row>
    )
  }
  function renderLines(lines: DiffLine[]) {
    if (!split) return lines.map((line, index) => renderLine(line, index))
    return splitLines(lines).map(([left, right], index) => (
      <div className='revisionRow' key={index}>
        {renderLine(left, 0, 'left')}
        {renderLine(right, 1, 'right')}
      </div>
    ))
  }
  function pair(removed: string, added: string) {
    return (
      <div className='revisionPair'>
        {removed ? (
          <del>
            <span>−</span>
            <pre>{removed}</pre>
          </del>
        ) : (
          split && <div className='revisionBlank' aria-hidden />
        )}
        {added ? (
          <ins>
            <span>+</span>
            <pre>{added}</pre>
          </ins>
        ) : (
          split && <div className='revisionBlank' aria-hidden />
        )}
      </div>
    )
  }
  return (
    <dialog
      className={split ? 'revision revisionSplit' : 'revision'}
      ref={dialog}
      aria-labelledby='compare-title'
      aria-describedby='compare-direction'
      onCancel={cancel}
      onKeyDown={e => {
        if (e.key === 'Escape') e.stopPropagation()
      }}
    >
      <div className='revisionHead'>
        <h2 id='compare-title'>
          {compare
            ? t('版本对比', 'Compare revision')
            : t('历史版本', 'Revision history')}
        </h2>
        <small id='compare-direction' className={split ? 'sr-only' : undefined}>
          v{version}
          {compare && <> → {t('当前草稿', 'Current draft')}</>}
        </small>
        {body && body.hunks.length > 0 && (
          <div className='revisionStats row'>
            <span className='sr-only'>
              {t('正文增删行数', 'Body line changes')}
            </span>
            <span>+{body.added}</span>
            <span>−{body.removed}</span>
          </div>
        )}
        {compare && !same && (
          <div className='revisionTools row'>
            {bodyChanged && (body || !collapsed) && (
              <button
                className='icon'
                title={collapseLabel}
                aria-label={collapseLabel}
                aria-pressed={collapsed}
                onClick={() => setCollapsed(!collapsed)}
              >
                <ChevronsDownUp size={17} aria-hidden />
              </button>
            )}
            <div
              className='editModes'
              role='group'
              aria-label={t('对比视图', 'Diff layout')}
            >
              {(
                [
                  [false, Rows2, t('统一查看器', 'Unified viewer')],
                  [true, Columns2, t('并排查看器', 'Side-by-side viewer')],
                ] as const
              ).map(([value, Icon, label]) => (
                <button
                  key={label}
                  className='icon'
                  title={label}
                  aria-label={label}
                  aria-pressed={split === value}
                  onClick={() => setSplit(value)}
                >
                  <Icon size={16} aria-hidden />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {compare ? (
        <div className='revisionBody' tabIndex={0}>
          {split && (
            <div className='revisionSides'>
              <span>v{version}</span>
              <span>{t('当前草稿', 'Current draft')}</span>
            </div>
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
                      {renderLines(lines)}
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
      ) : (
        <div className='revisionArticle stack' tabIndex={0}>
          <h2>{revision.title}</h2>
          {revision.description && <p>{revision.description}</p>}
          {revision.tags && <small>{revision.tags}</small>}
          <MarkdownPreview
            lang={lang}
            locale={locale}
            markdown={revision.markdown}
          />
        </div>
      )}
      <div className='revisionActions row'>
        {same ? (
          <small>
            {t('与当前草稿一致。', 'This matches the current draft.')}
          </small>
        ) : (
          <button
            onClick={() => {
              setCompare(!compare)
              setSplit(false)
            }}
          >
            {compare
              ? t('阅读原文', 'Read revision')
              : t('查看修改', 'Show changes')}
          </button>
        )}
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
