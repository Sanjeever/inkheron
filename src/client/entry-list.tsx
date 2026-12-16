import { useEffect, useState } from 'react'
import { Languages, Search, Trash2 } from 'lucide-react'
import { Select, words, visibilityLabels } from '../shared/ui'
import {
  makeDraft,
  type SiteInfo,
  type Draft,
  type Locale,
  type EntrySummary,
} from '../shared/content'
import type { LocalDraft } from './draft-loader'
import { useTranslation } from 'react-i18next'
import { adminI18n } from './i18n'
import { api, explain } from './api'
import { useAdminAction } from './admin-action'
import { Pager, usePager } from './pager'

// 编辑器打开时列表会卸载，筛选条件和页码由后台页面保留。
export function useEntryFilters(tab: string, section: string) {
  const [query, setQuery] = useState('')
  const [filter, filterBy] = useState('all')
  const [sort, order] = useState('updated')
  const { offset, page, size } = usePager(
    width => (width < 1150 ? 68 : 52),
    240,
    318
  )
  useEffect(() => {
    page(0)
    filterBy('all')
    setQuery('')
  }, [tab, section])
  return { query, setQuery, filter, filterBy, sort, order, offset, page, size }
}

type Props = {
  lang: Locale
  site: SiteInfo
  tab: 'post' | 'page' | 'trash'
  bilingual: boolean
  locals: LocalDraft[]
  openDraft: (target: string | Draft) => void
  filters: ReturnType<typeof useEntryFilters>
}
export function EntryList({
  lang,
  site,
  tab,
  bilingual,
  locals,
  openDraft,
  filters,
}: Props) {
  const { query, setQuery, filter, filterBy, sort, order, offset, page, size } =
    filters

  const [items, setItems] = useState<EntrySummary[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, select] = useState<string[]>([])
  const [revision, reload] = useState(0)
  const { error, setError, run } = useAdminAction(lang)
  const t = words(lang)
  const access = visibilityLabels(lang)
  const { t: label } = useTranslation(undefined, { i18n: adminI18n, lng: lang })
  useEffect(() => select([]), [size])
  useEffect(() => {
    select([])
    let current = true
    setLoading(true)
    setError('')
    const timer = setTimeout(
      () => {
        api<EntrySummary[]>(
          'posts?' +
            new URLSearchParams({
              kind: tab,
              q: query,
              filter,
              sort,
              offset: String(offset),
            })
        )
          .then(rows => {
            if (current) {
              if (!rows.length && offset) page(offset - size)
              else setItems(rows)
            }
          })
          .catch(e => {
            if (current) setError(explain(lang, e))
          })
          .finally(() => {
            if (current) setLoading(false)
          })
      },
      query ? 180 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [revision, tab, filter, sort, query, offset])
  const showLanguages =
    bilingual ||
    items.some(d => d.locale !== site.locale || d.translated) ||
    filter === 'en' ||
    filter === 'zh-CN'
  const visible = items.slice(0, size)
  const needle = query.toLowerCase()
  const localItems = locals.filter(
    d =>
      !offset &&
      d.kind === tab &&
      ['all', 'draft', d.locale].includes(filter) &&
      [d.title, d.tags, d.slug].some(s => s.toLowerCase().includes(needle))
  )
  const batch = (action: string) =>
    run(async () => {
      if (
        action === 'purge' &&
        !confirm(
          t(
            '永久删除选中内容及历史版本？',
            'Permanently delete the selection and all its revisions?'
          )
        )
      )
        return
      await api('posts/batch', 'POST', { ids: selected, action })
      page(0)
      reload(v => v + 1)
    })
  return (
    <>
      {error && <p role='alert'>{error}</p>}
      {(items.length > 0 ||
        localItems.length > 0 ||
        query ||
        filter !== 'all' ||
        offset > 0) && (
        <div className='listTools'>
          <div className='row filters'>
            <div className='searchField'>
              <Search size={16} aria-hidden />
              <input
                maxLength={220}
                type='search'
                aria-label={label('search')}
                placeholder={label('search')}
                value={query}
                onChange={e => {
                  page(0)
                  setQuery(e.target.value)
                }}
              />
            </div>
            <Select
              aria-label={t('筛选', 'Filter')}
              value={filter}
              onChange={e => {
                page(0)
                filterBy(e.target.value)
              }}
            >
              <option value='all'>{t('全部', 'All')}</option>
              {(['draft', 'published', 'scheduled', 'edited'] as const).map(
                k => (
                  <option key={k} value={k}>
                    {label(k)}
                  </option>
                )
              )}
              <optgroup label={t('访问权限', 'Visibility')}>
                {Object.entries(access).map(([key, title]) => (
                  <option value={key} key={key}>
                    {title}
                  </option>
                ))}
              </optgroup>
              {showLanguages && (
                <>
                  {' '}
                  <option value='en'>English</option>
                  <option value='zh-CN'>简体中文</option>
                </>
              )}
            </Select>
            <Select
              aria-label={t('排序', 'Sort')}
              value={sort}
              onChange={e => {
                page(0)
                order(e.target.value)
              }}
            >
              <option value='updated'>{t('最近修改', 'Last edited')}</option>
              <option value='title'>{t('标题', 'Title')}</option>
              <option value='published'>{t('发布时间', 'Published')}</option>
            </Select>
          </div>
          {!!selected.length && (
            <div className='row wrap bulkActions'>
              <button onClick={() => select(visible.map(v => v.id))}>
                {t('全选本页', 'Select page')} · {selected.length}
              </button>
              <button onClick={() => select([])}>{t('取消', 'Clear')}</button>
              {tab === 'trash' ? (
                <>
                  <button onClick={() => batch('restore')}>
                    {label('restore')}
                  </button>
                  <button
                    className='button button--danger'
                    onClick={() => batch('purge')}
                  >
                    {t('永久删除', 'Delete permanently')}
                  </button>
                </>
              ) : (
                <button
                  className='button button--danger'
                  onClick={() => batch('trash')}
                >
                  {label('remove')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {localItems.map(d => (
        <div className='entry' key={d.id}>
          <button className='entryTitle' onClick={() => openDraft(d.id)}>
            {d.title || t('未命名', 'Untitled')}
          </button>
          <small>{t('仅本机', 'On device')}</small>
        </div>
      ))}
      {visible.length === 0 && !localItems.length && !error && (
        <div className='py-17 text-center text-muted' role='status'>
          {loading ? (
            t('加载中…', 'Loading…')
          ) : tab === 'page' && !query && filter === 'all' && !offset ? (
            <button
              className='button button--secondary'
              onClick={() =>
                openDraft({
                  ...makeDraft(site.locale, 'page'),
                  title: words(site.locale)('关于我', 'About me'),
                  slug: 'about',
                  markdown: words(site.locale)(
                    '你好，我是' + site.author + '。\n\n## 关于这个博客\n\n',
                    'Hi, I’m ' + site.author + '.\n\n## About this blog\n\n'
                  ),
                })
              }
            >
              {t('用「关于我」模板新建页面', 'Start with an About page')}
            </button>
          ) : (
            label(query || filter !== 'all' ? 'noResults' : 'empty')
          )}
        </div>
      )}
      {visible.map(d => {
        const state = !d.path
          ? 'draft'
          : d.published_at! > Date.now()
            ? 'scheduled'
            : d.version !== d.published_version
              ? 'edited'
              : 'published'
        return (
          <div className='entry postEntry' key={d.id}>
            <label className='entryCheck'>
              <input
                type='checkbox'
                aria-label={t('选择 ', 'Select ') + (d.title || d.slug || d.id)}
                checked={selected.includes(d.id)}
                onChange={e =>
                  select(
                    e.target.checked
                      ? [...selected, d.id]
                      : selected.filter(id => id !== d.id)
                  )
                }
              />
            </label>
            <button
              className='entryOpen'
              aria-labelledby={'title-' + d.id}
              aria-describedby={'meta-' + d.id}
              title={d.title || d.slug}
              disabled={!!d.trashed_at}
              onClick={() => openDraft(d.id)}
            >
              <span className='entryTitle' id={'title-' + d.id}>
                {d.title || d.slug || t('未命名', 'Untitled')}
              </span>
              <span className='entryMeta' id={'meta-' + d.id}>
                {showLanguages && (
                  <small lang={d.locale}>
                    {d.locale === 'en' ? 'English' : '中文'}
                  </small>
                )}
                <small
                  className='entryAccess'
                  title={t('访问权限', 'Visibility')}
                >
                  {d.path ? access[d.visibility] : t('仅作者', 'Author only')}
                </small>
                <small className='entryState' data-state={state}>
                  {label(state)}
                </small>
                <small>
                  {new Date(d.updated_at).toLocaleDateString(lang, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </small>
              </span>
            </button>
            <div className='entryActions'>
              {showLanguages && !d.trashed_at && !d.translated && (
                <button
                  className='button button--icon'
                  aria-label={label('translate')}
                  title={label('translate')}
                  onClick={() =>
                    openDraft(
                      makeDraft(
                        d.locale === 'en' ? 'zh-CN' : 'en',
                        d.kind,
                        d.content_id
                      )
                    )
                  }
                >
                  <Languages size={15} />
                </button>
              )}
              <button
                className={
                  d.trashed_at
                    ? 'button button--icon'
                    : 'button button--icon button--danger'
                }
                aria-label={label(d.trashed_at ? 'restore' : 'remove')}
                title={label(d.trashed_at ? 'restore' : 'remove')}
                onClick={() =>
                  run(async () => {
                    await api(
                      'posts/' + d.id + (d.trashed_at ? '/restore' : '/trash'),
                      'POST'
                    )
                    reload(v => v + 1)
                  })
                }
              >
                {d.trashed_at ? label('restore') : <Trash2 size={15} />}
              </button>
            </div>
          </div>
        )
      })}
      <Pager
        lang={lang}
        offset={offset}
        set={page}
        size={size}
        more={items.length > size}
      />
    </>
  )
}
