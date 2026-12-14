import { useEffect, useState } from 'react'
import { Check, ChevronRight, Plus } from 'lucide-react'
import { api, explain } from './api'
import type { EntrySummary, Locale } from '../shared/content'
import { Select, visibilityLabels, words } from '../shared/ui'
import { Pager, usePager } from './pager'
import {
  GroupChoices,
  SeriesDialog,
  SeriesPicker,
  updateSeries,
  type Series,
} from './series'
type Row = Pick<
  EntrySummary,
  | 'id'
  | 'locale'
  | 'title'
  | 'kind'
  | 'version'
  | 'tags'
  | 'visibility'
  | 'path'
  | 'published_at'
> & { name: string | null; position: number | null }
function status(row: Row, lang: Locale) {
  const t = words(lang)
  if (!row.path) return t('草稿', 'Draft')
  if (row.published_at! > Date.now()) return t('定时', 'Scheduled')
  return row.visibility === 'public'
    ? ''
    : visibilityLabels(lang)[row.visibility]
}
export function Groups({
  lang,
  defaultLocale,
}: {
  lang: Locale
  defaultLocale: Locale
}) {
  const t = words(lang)
  const [q, search] = useState('')
  const [directory, choose] = useState('series')
  const { offset, page, size } = usePager(
    directory === 'series' ? 64 : 55,
    290,
    356
  )
  const [version, load] = useState(0)
  const [rows, list] = useState<Row[]>([])
  const [error, fail] = useState('')
  const [loading, pending] = useState(true)
  const [names, show] = useState<Series[]>([])
  const [adding, add] = useState<Target>()
  const [editing, edit] = useState<Row>()
  const [expanded, expand] = useState<Target>()
  const label =
    directory === 'series'
      ? t('搜索合集', 'Search series')
      : directory === 'tags'
        ? t('搜索标签', 'Search tags')
        : t('标题、标签或合集', 'Title, tag or series')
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
            if (current) {
              if (!result.length && offset) page(offset - size)
              show(result)
            }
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
  }, [q, offset, version, lang, directory, page, size])
  return (
    <>
      <div className='row wrap sectionTabs groupTabs'>
        {[
          ['series', t('合集', 'Series')],
          ['tags', t('草稿标签', 'Draft tags')],
          ['', t('内容', 'Content')],
        ].map(([key, name]) => (
          <button
            aria-pressed={key === directory}
            key={key}
            onClick={() => {
              if (key === directory) return
              choose(key)
              expand(undefined)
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
      <div className='row between groupFilter'>
        <input
          className='filter'
          value={q}
          type='search'
          maxLength={220}
          aria-label={label}
          placeholder={label}
          onChange={e => {
            page(0)
            search(e.target.value)
          }}
        />
        {directory === 'series' && (
          <button
            className='primary'
            onClick={() => add({ locale: defaultLocale, name: '' })}
          >
            <Plus size={16} />
            {t('新建合集', 'New series')}
          </button>
        )}
      </div>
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
        names.slice(0, size).map(row => {
          const open =
            expanded?.locale === row.locale && expanded.name === row.name
          const rename = (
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
                  expand(undefined)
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
          )
          return directory === 'tags' ? (
            <details className='lineItem' key={row.locale + row.name + version}>
              <summary>
                {row.name} · {row.locale} <small>({row.total})</small>
              </summary>
              {rename}
            </details>
          ) : (
            <section
              className='lineItem seriesItem'
              key={row.locale + row.name}
            >
              <div className='row between'>
                <button
                  aria-expanded={open}
                  onClick={() => expand(open ? undefined : row)}
                >
                  <ChevronRight size={15} />
                  <span>
                    {row.name}
                    <small>
                      {row.locale} ·{' '}
                      {t(
                        row.total + ' 篇',
                        row.total === 1 ? '1 post' : row.total + ' posts'
                      )}
                    </small>
                  </span>
                </button>
                <button className='seriesAction' onClick={() => add(row)}>
                  <Plus size={15} />
                  {t('添加文章', 'Add post')}
                </button>
              </div>
              {open && (
                <div className='seriesMembers'>
                  <GroupChoices<Row>
                    lang={lang}
                    key={version}
                    params={{ locale: row.locale, members: row.name }}
                    label={t('在合集中搜索', 'Search in series')}
                    render={post => (
                      <button
                        key={post.id}
                        className='seriesChoice row between'
                        onClick={() => edit(post)}
                      >
                        <small>#{post.position}</small>
                        <span>
                          {post.title || t('未命名', 'Untitled')}
                          {status(post, lang) && (
                            <small>{status(post, lang)}</small>
                          )}
                        </span>
                        <small>{t('编辑', 'Edit')}</small>
                      </button>
                    )}
                  />
                  <details>
                    <summary>
                      {t('重命名或移除合集', 'Rename or remove series')}
                    </summary>
                    {rename}
                  </details>
                </div>
              )}
            </section>
          )
        })}
      {!directory &&
        rows.slice(0, size).map(row => (
          <details className='lineItem' key={row.id + row.version}>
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
                <button
                  className='seriesAction'
                  type='button'
                  onClick={() => edit(row)}
                >
                  {row.name
                    ? t('编辑合集', 'Edit series')
                    : t('加入合集', 'Add to series')}
                </button>
              )}
              <button className='primary'>{t('保存标签', 'Save tags')}</button>
            </form>
          </details>
        ))}
      {adding && (
        <AddPost
          lang={lang}
          target={adding}
          close={() => add(undefined)}
          saved={target => {
            add(undefined)
            if (!adding.name) {
              search(target.name)
              page(0)
            }
            expand(target)
            load(v => v + 1)
          }}
        />
      )}
      {editing && (
        <SeriesPicker
          lang={lang}
          locale={editing.locale}
          name={editing.name ?? ''}
          position={editing.position}
          close={() => edit(undefined)}
          save={async (name, position) => {
            await updateSeries(
              editing.id,
              editing.version,
              editing.name ?? '',
              name,
              position
            )
            load(v => v + 1)
          }}
        />
      )}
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

type Target = Pick<Series, 'name' | 'locale'>
function AddPost({
  lang,
  target,
  saved,
  close,
}: {
  lang: Locale
  target: Target
  saved: (target: Target) => void
  close: () => void
}) {
  const t = words(lang)
  const [name, change] = useState(target.name)
  const [locale, language] = useState(target.locale)
  const [post, select] = useState<Row>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const title = target.name
    ? t('添加文章', 'Add post')
    : t('新建合集', 'New series')
  return (
    <SeriesDialog lang={lang} title={title} busy={busy} close={close}>
      <form
        className='stack'
        onSubmit={async e => {
          e.preventDefault()
          if (!post || !name.trim() || busy) return
          lock(true)
          try {
            await updateSeries(
              post.id,
              post.version,
              post.name ?? '',
              name.trim()
            )
            saved({ name: name.trim(), locale })
          } catch (e) {
            fail(explain(lang, e))
            lock(false)
          }
        }}
      >
        {target.name ? (
          <div>
            {name} <small>· {locale}</small>
          </div>
        ) : (
          <div className='seriesOrder'>
            <label>
              {t('合集名称', 'Series name')}
              <input
                maxLength={100}
                required
                value={name}
                onChange={e => change(e.target.value)}
              />
            </label>
            <label>
              {t('语言', 'Language')}
              <Select
                value={locale}
                onChange={e => {
                  language(e.target.value as Locale)
                  select(undefined)
                }}
              >
                <option value='en'>en</option>
                <option value='zh-CN'>zh-CN</option>
              </Select>
            </label>
          </div>
        )}
        <GroupChoices<Row>
          key={locale}
          lang={lang}
          params={{ locale, exclude: target.name }}
          label={t('搜索文章标题', 'Search post titles')}
          reset={() => select(undefined)}
          render={row => (
            <button
              type='button'
              key={row.id}
              className='seriesChoice row between'
              disabled={busy}
              aria-pressed={post?.id === row.id}
              onClick={() => select(row)}
            >
              <span>
                {row.title || t('未命名', 'Untitled')}
                <small>
                  {[status(row, lang), row.name].filter(Boolean).join(' · ')}
                </small>
              </span>
              {post?.id === row.id && <Check size={16} />}
            </button>
          )}
        />
        {error && <p role='alert'>{error}</p>}
        <div className='row between'>
          {post?.name && (
            <small>
              {t('移出「' + post.name + '」', 'Remove from ' + post.name)}
            </small>
          )}
          <button
            className='primary'
            disabled={
              busy || !post || !name.trim() || post.name === name.trim()
            }
          >
            {post?.name
              ? t('移入合集', 'Move to series')
              : target.name
                ? t('添加', 'Add')
                : t('创建并添加', 'Create and add')}
          </button>
        </div>
      </form>
    </SeriesDialog>
  )
}
