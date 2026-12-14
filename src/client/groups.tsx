import { useEffect, useState } from 'react'
import { api, explain } from './api'
import type { EntrySummary, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { Pager, usePager } from './pager'
type Row = EntrySummary & { name: string | null; position: number | null }
export function Groups({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [q, search] = useState('')
  const { offset, page, size } = usePager(55, 290, 356)
  const [version, load] = useState(0)
  const [rows, list] = useState<Row[]>([])
  const [error, fail] = useState('')
  const [loading, pending] = useState(true)
  const [directory, choose] = useState('')
  const [names, show] = useState<
    { locale: Locale; name: string; total: number }[]
  >([])
  useEffect(() => {
    let current = true
    pending(true)
    fail('')
    const params = new URLSearchParams({ offset: String(offset), q })
    if (directory) params.set('directory', directory)
    const timer = setTimeout(
      async () => {
        try {
          const path = 'groups?' + params
          if (directory) {
            const result = await api<typeof names>(path)
            if (current) show(result)
          } else {
            const result = await api<Row[]>(path)
            if (current) list(result)
          }
        } catch (e) {
          if (current) fail(explain(lang, e))
        } finally {
          if (current) pending(false)
        }
      },
      q ? 160 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [q, offset, version, lang, directory])
  return (
    <>
      <div className='row wrap discussion'>
        {[
          ['', t('内容', 'Content')],
          ['tags', t('草稿标签', 'Draft tags')],
          ['series', t('合集', 'Series')],
        ].map(([key, name]) => (
          <button
            className={key === directory ? 'primary' : 'secondary'}
            aria-pressed={key === directory}
            key={key}
            onClick={() => {
              if (key === directory) return
              choose(key)
              page(0)
              show([])
              search('')
              fail('')
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <input
        className='filter'
        value={q}
        type='search'
        aria-label={t('标题、标签或合集', 'Title, tag or series')}
        placeholder={t('标题、标签或合集', 'Title, tag or series')}
        onChange={e => {
          page(0)
          search(e.target.value)
        }}
      />
      {error && <p role='alert'>{error}</p>}
      {!error && !(directory ? names : rows).length && (
        <p className='empty' role='status'>
          {loading
            ? t('加载中…', 'Loading…')
            : q
              ? t('没有匹配的内容', 'No matches')
              : t('暂无内容', 'No entries yet')}
        </p>
      )}
      {directory &&
        names.slice(0, size).map(row => (
          <details className='lineItem' key={row.locale + row.name + version}>
            <summary>
              {row.name} · {row.locale} <small>({row.total})</small>
            </summary>
            <form
              className='stack'
              onSubmit={async e => {
                e.preventDefault()
                const replacement = String(
                  new FormData(e.currentTarget).get('replacement')
                ).trim()
                if (
                  replacement === row.name ||
                  !confirm(
                    (directory === 'tags'
                      ? t(
                          '修改草稿标签，重新发布后生效',
                          'Change draft tags, effective upon republication'
                        )
                      : t('立即修改合集', 'Update the series immediately')) +
                      ' · ' +
                      row.total +
                      '?'
                  )
                )
                  return
                try {
                  await api('groups', 'PATCH', {
                    kind: directory,
                    name: row.name,
                    locale: row.locale,
                    replacement,
                  })
                  page(0)
                  load(v => v + 1)
                  fail('')
                } catch (e) {
                  fail(explain(lang, e))
                }
              }}
            >
              <label>
                {t('新名称（留空移除）', 'New name (clear to remove)')}
                <input
                  name='replacement'
                  defaultValue={row.name}
                  maxLength={directory === 'tags' ? 400 : 100}
                />
              </label>
              <button className='primary'>
                {t('批量应用', 'Apply to all')}
              </button>
            </form>
          </details>
        ))}
      {!directory &&
        rows.slice(0, size).map(row => (
          <details className='lineItem' key={row.id + version}>
            <summary>
              {row.title || row.id} · {row.locale}{' '}
              <small>
                {row.name && row.name + ' #' + row.position} {row.tags}
              </small>
            </summary>
            <form
              className='stack'
              onSubmit={async e => {
                e.preventDefault()
                const data = Object.fromEntries(new FormData(e.currentTarget))
                try {
                  await api('groups', 'PUT', {
                    id: row.id,
                    version: row.version,
                    tags: data.tags,
                    name: data.name ?? '',
                    position: Number(data.position ?? 0),
                  })
                  fail('')
                  load(v => v + 1)
                } catch (e) {
                  fail(explain(lang, e))
                }
              }}
            >
              <label>
                {t(
                  '草稿标签（重新发布后生效）',
                  'Draft tags (republish to apply)'
                )}
                <input name='tags' maxLength={400} defaultValue={row.tags} />
              </label>
              {row.kind === 'post' && (
                <div className='pair'>
                  <label>
                    {t('合集', 'Series')}
                    <input
                      name='name'
                      list='names'
                      maxLength={100}
                      defaultValue={row.name ?? ''}
                    />
                  </label>
                  <label>
                    {t('顺序', 'Order')}
                    <input
                      name='position'
                      type='number'
                      min={0}
                      max={999999}
                      defaultValue={row.position ?? 0}
                    />
                  </label>
                </div>
              )}
              <button className='primary'>{t('保存', 'Save')}</button>
            </form>
          </details>
        ))}
      <datalist id='names'>
        {Array.from(new Set(rows.map(r => r.name))).map(
          n => n && <option key={n}>{n}</option>
        )}
      </datalist>
      <Pager
        lang={lang}
        offset={offset}
        set={page}
        size={size}
        more={(directory ? names : rows).length > size}
      />
    </>
  )
}
