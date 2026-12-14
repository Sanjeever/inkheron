import { useState, useEffect } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'

type Row = { label: string; total: number }
type Report = { enabled: boolean; days: Row[]; pages: Row[]; sources: Row[] }
export function Traffic({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [report, show] = useState<Report>()
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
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
  function list(title: string, rows: Row[], source = false) {
    const max = Math.max(1, ...rows.map(row => row.total))
    return (
      <section className='stack'>
        <h2>{title}</h2>
        {rows.map((row, i) => (
          <div key={i} className='row between'>
            <span className='entryTitle'>
              {source ? sources[row.label] : row.label}
            </span>
            <meter max={max} value={row.total} />
            {row.total}
          </div>
        ))}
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
              {list(t('每日访问', 'Daily views'), report.days)}
              {list(t('热门内容', 'Top pages'), report.pages)}
              {list(t('来源', 'Sources'), report.sources, true)}
            </>
          )}
        </>
      )}
    </section>
  )
}
