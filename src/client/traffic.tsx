import { useState, useEffect } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'
import { PageList } from './pager'

type Row = { label: string; total: number }
type Report = {
  enabled: boolean
  today: string
  days: Row[]
  pages: Row[]
  sources: Row[]
}

function DailyChart({ lang, report }: { lang: Locale; report: Report }) {
  const t = words(lang)
  const [active, select] = useState(29)
  const counts = new Map(report.days.map(d => [d.label, d.total]))
  const end = Date.parse(report.today)
  const format = new Intl.DateTimeFormat(lang, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  })
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(end - (29 - i) * 86400000)
    return {
      label: format.format(date),
      total: counts.get(date.toISOString().slice(0, 10)) ?? 0,
    }
  })
  const peak = Math.max(...days.map(d => d.total))
  const current = days[active]
  return (
    <figure className='daily'>
      <figcaption className='row between'>
        <span>{t('每日样本', 'Daily samples')}</span>
        <span>
          {current.label} ·{' '}
          <strong>{current.total.toLocaleString(lang)}</strong>
        </span>
      </figcaption>
      <div className='plotArea'>
        <div className='plotAxis' aria-hidden='true'>
          <span>{peak.toLocaleString(lang)}</span>
          <span>0</span>
        </div>
        <div
          className='plot'
          role='group'
          aria-label={t('每日样本', 'Daily samples')}
        >
          {days.map(({ label, total }, i) => (
            <button
              key={label}
              type='button'
              aria-label={label + ' · ' + total.toLocaleString(lang)}
              aria-pressed={active === i}
              tabIndex={active === i ? 0 : -1}
              onFocus={() => select(i)}
              onPointerEnter={e => {
                if (
                  e.pointerType === 'mouse' &&
                  !e.currentTarget.parentElement?.matches(':focus-within')
                )
                  select(i)
              }}
              onClick={() => select(i)}
              onKeyDown={e => {
                const jumps: Record<string, number> = {
                  ArrowLeft: i - 1,
                  ArrowRight: i + 1,
                  Home: 0,
                  End: days.length - 1,
                }
                const next = jumps[e.key]
                if (next === undefined) return
                e.preventDefault()
                e.currentTarget.parentElement
                  ?.querySelectorAll('button')
                  [next]?.focus()
              }}
            >
              {total > 0 && (
                <span style={{ height: (100 * total) / peak + '%' }} />
              )}
            </button>
          ))}
        </div>
        <div className='plotDates row between' aria-hidden='true'>
          {[0, 7, 14, 21, 29].map(i => (
            <span key={i}>{days[i].label}</span>
          ))}
        </div>
      </div>
    </figure>
  )
}
export function Traffic({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [report, show] = useState<Report>()
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [view, choose] = useState<'pages' | 'sources'>('pages')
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
  const total = report?.days.reduce((n, row) => n + row.total, 0) ?? 0
  const percent = new Intl.NumberFormat(lang, {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  return (
    <section className='report' aria-busy={busy}>
      {error && <p role='alert'>{error}</p>}
      {report && (
        <>
          <div className='reportHeader row between wrap'>
            <small>
              {t(
                '最近 30 天 · UTC · 25% 随机抽样',
                'Last 30 days · UTC · 25% random sample'
              )}
            </small>
            <label className='row'>
              <input
                type='checkbox'
                role='switch'
                disabled={busy}
                checked={report.enabled}
                onChange={e => load(e.target.checked)}
              />
              {t('开启访问统计', 'Enable analytics')}
            </label>
          </div>
          {!report.days.length ? (
            <p className='empty'>{t('暂无样本', 'No samples yet')}</p>
          ) : (
            <>
              <div className='reportTotal'>
                <strong>{total.toLocaleString(lang)}</strong>
                <small>{t('访问样本', 'View samples')}</small>
              </div>
              <DailyChart lang={lang} report={report} />
              <div className='reportTabs row sectionTabs'>
                {(
                  [
                    ['pages', t('热门内容', 'Top pages')],
                    ['sources', t('来源', 'Sources')],
                  ] as const
                ).map(([key, title]) => (
                  <button
                    key={key}
                    aria-pressed={key === view}
                    onClick={() => choose(key)}
                  >
                    {title}
                  </button>
                ))}
                <small>{t('样本数', 'Samples')}</small>
                <small>{t('占比', 'Share')}</small>
              </div>
              <PageList
                key={view}
                lang={lang}
                rows={report[view]}
                rowHeight={44}
                reserved={540}
                render={(row, i) => {
                  const name =
                    view === 'sources' ? sources[row.label] : row.label
                  const share = row.total / total
                  return (
                    <div className='reportRow row' key={i}>
                      <span title={name}>{name}</span>
                      <span className='reportBar' aria-hidden='true'>
                        <span style={{ width: share * 100 + '%' }} />
                      </span>
                      <span>{row.total.toLocaleString(lang)}</span>
                      <small>{percent.format(share)}</small>
                    </div>
                  )
                }}
              />
            </>
          )}
        </>
      )}
    </section>
  )
}
