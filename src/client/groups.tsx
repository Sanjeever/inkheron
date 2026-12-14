import { useEffect, useState } from 'react'
import { api, explain } from './api'
import type { EntrySummary, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { Pager } from './library'
type Row = EntrySummary & { name: string | null; position: number | null }
export function Groups({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [q, search] = useState('')
  const [offset, page] = useState(0)
  const [version, load] = useState(0)
  const [rows, list] = useState<Row[]>([])
  const [error, fail] = useState('')
  useEffect(() => {
    let current = true
    const timer = setTimeout(
      () =>
        api<Row[]>('groups?offset=' + offset + '&q=' + encodeURIComponent(q))
          .then(r => {
            if (current) list(r)
          })
          .catch(e => fail(explain(lang, e))),
      160
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [q, offset, version, lang])
  return (
    <>
      <input
        className='filter'
        type='search'
        placeholder={t('标题、标签或合集', 'Title, tag or series')}
        onChange={e => {
          page(0)
          search(e.target.value)
        }}
      />
      {error && <p role='alert'>{error}</p>}
      {rows.slice(0, 20).map(row => (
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
      <Pager lang={lang} offset={offset} set={page} more={rows.length > 20} />
    </>
  )
}
