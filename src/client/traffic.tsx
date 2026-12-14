import { useState, useEffect } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'
import { PageList } from './pager'

type Row = { label: string; total: number }
type Report = { enabled: boolean; days: Row[]; pages: Row[]; sources: Row[] }
export function Traffic({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [report, show] = useState<Report>()
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [view, choose] = useState<'days' | 'pages' | 'sources'>('days')
  async function load(enabled?: boolean) {
    set(true)
    fail('')
    try {
      if (enabled !== undefined) await api('traffic', 'PUT', { enabled })
      show(await api<Report>('traffic'))
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  const sources: Record<string, string> = {
    direct: t('直接访问', 'Direct'),
    internal: t('站内', 'Internal'),
    external: t('外部链接', 'External'),
    search: t('搜索引擎', 'Search'),
  }
  function list(rows: Row[]) {
    const max = Math.max(1, ...rows.map(row => row.total))
    return (
      <section className='stack report' key={view}>
        <PageList
          lang={lang}
          rows={rows}
          rowHeight={36}
          reserved={332}
          render={(row, i) => (
            <div key={i} className='row between'>
              <span
                className='entryTitle'
                title={view === 'sources' ? sources[row.label] : row.label}
              >
                {view === 'sources' ? sources[row.label] : row.label}
              </span>
              <meter
                max={max}
                value={row.total}
                aria-label={view === 'sources' ? sources[row.label] : row.label}
              />
              {row.total}
            </div>
          )}
        />
      </section>
    )
  }
  return (
    <section className='stack discussion'>
      {error && <p role='alert'>{error}</p>}
      {report && (
        <>
          <label className='row'>
            <input
              type='checkbox'
              disabled={busy}
              checked={report.enabled}
              onChange={e => load(e.target.checked)}
            />
            {t('开启访问统计', 'Enable analytics')}
          </label>
          <small>
            {t(
              '最近 30 天 · UTC · 25% 随机抽样，显示实际样本数',
              'Last 30 days · UTC · Sample counts at 25% random sampling'
            )}
          </small>
          {!report.days.length ? (
            <p className='empty'>{t('暂无样本', 'No samples yet')}</p>
          ) : (
            <>
              <div className='row wrap'>
                {(
                  [
                    ['days', t('每日访问', 'Daily views')],
                    ['pages', t('热门内容', 'Top pages')],
                    ['sources', t('来源', 'Sources')],
                  ] as const
                ).map(([key, title]) => (
                  <button
                    key={key}
                    aria-pressed={key === view}
                    className={key === view ? 'primary' : 'secondary'}
                    onClick={() => choose(key)}
                  >
                    {title}
                  </button>
                ))}
              </div>
              {list(report[view])}
            </>
          )}
        </>
      )}
    </section>
  )
}
