import { lazy, Suspense, useEffect, useState } from 'react'
import { entries, get } from 'idb-keyval'
import { Account } from './client/account'
import { Groups } from './client/groups'
import { Moderation } from './client/moderation'
import { Traffic } from './client/traffic'
import { Tokens } from './client/tokens'
import Library, { Pager } from './client/library'
import { BackupPanel } from './client/backup-panel'
import { useTranslation } from 'react-i18next'
import { adminI18n } from './client/i18n'
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Languages,
  LogOut,
  MessageSquareText,
  Plus,
  Settings2,
  Trash2,
  Images,
  Tags,
  Bell,
  ChartColumn,
  FileInput,
  PanelsTopLeft,
  MessagesSquare,
} from 'lucide-react'
import { api, explain } from './client/api'
import { Login } from './client/login'
import { Logo, words, Theme } from './shared/ui'
import {
  makeDraft,
  type Draft,
  type EntrySummary,
  type Locale,
  type SiteInfo,
} from './shared/content'

const Editor = lazy(() => import('./client/editor'))
const Imports = lazy(() => import('./client/imports'))
const Showcase = lazy(() => import('./client/showcase'))
type Status = { site: SiteInfo | null; authenticated: boolean }
type Tab =
  | Draft['kind']
  | 'trash'
  | 'settings'
  | 'media'
  | 'groups'
  | 'comments'
  | 'inbox'
  | 'traffic'
  | 'imports'
  | 'showcase'
export function Admin() {
  const [lang, setLang] = useState<Locale>('en')
  const [status, setStatus] = useState<Status>()
  const [items, setItems] = useState<EntrySummary[]>([])
  const [locals, setLocals] = useState<Draft[]>([])
  const [tab, setTab] = useState<Tab>('post')
  const [query, setQuery] = useState('')
  const [filter, filterBy] = useState('all')
  const [sort, order] = useState('updated')
  const [offset, page] = useState(0)
  const [selected, select] = useState<string[]>([])
  const [revision, reload] = useState(0)
  const [empty, isEmpty] = useState(false)
  const kind = tab === 'post' || tab === 'note' || tab === 'page'
  const [active, setActive] = useState<{ initial: Draft; local?: Draft }>()
  const [error, setError] = useState('')
  const t = words(lang)
  const { t: label } = useTranslation(undefined, { i18n: adminI18n, lng: lang })
  function toggle() {
    const next = lang === 'en' ? 'zh-CN' : 'en'
    localStorage.setItem('admin_lang', next)
    setLang(next)
  }
  function run(fn: () => Promise<void>) {
    setError('')
    fn().catch(e => setError(explain(lang, e)))
  }
  async function refresh() {
    const status = await api<Status>('auth/status')
    setStatus(status)
    if (status.authenticated) {
      reload(v => v + 1)
      const local = await entries<string, Draft>()
      setLocals(
        local
          .filter(([key, item]) => key.startsWith('draft:') && !item.version)
          .map(([, item]) => item)
      )
    }
  }
  useEffect(() => {
    setLang(
      (localStorage.getItem('admin_lang') ?? navigator.language).startsWith(
        'zh'
      )
        ? 'zh-CN'
        : 'en'
    )
    run(refresh)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    if (!status?.authenticated) return
    select([])
    let current = true
    if (tab === 'settings') {
      run(async () => {
        const rows = await api<EntrySummary[]>('posts')
        if (current) isEmpty(!rows.length)
      })
      return () => {
        current = false
      }
    }
    if (!kind && tab !== 'trash') return
    const timer = setTimeout(
      () =>
        run(async () => {
          const rows = await api<EntrySummary[]>(
            'posts?' +
              new URLSearchParams({
                kind: tab,
                q: query,
                filter,
                sort,
                offset: String(offset),
              })
          )
          if (current) setItems(rows)
        }),
      query ? 180 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [revision, tab, filter, sort, query, offset, status?.authenticated])
  if (!status) return <main className='center'>{error || 'InkHeron'}</main>
  if (!status.site || !status.authenticated)
    return (
      <Login
        lang={lang}
        setup={!status.site}
        toggle={toggle}
        done={() => run(refresh)}
      />
    )
  const site = status.site
  if (active)
    return (
      <Suspense
        fallback={
          <main className='center'>{t('加载编辑器…', 'Loading editor…')}</main>
        }
      >
        <Editor
          key={active.initial.id}
          lang={lang}
          initial={active.initial}
          local={active.local}
          close={() => {
            setActive(undefined)
            run(refresh)
          }}
        />
      </Suspense>
    )
  const nav = [
    ['post', label('post'), BookOpen],
    ['note', label('note'), MessageSquareText],
    ['page', label('page'), FileText],
    ['media', t('媒体库', 'Media'), Images],
    ['groups', t('标签与合集', 'Tags & series'), Tags],
    ['comments', t('评论', 'Comments'), MessagesSquare],
    ['inbox', t('通知', 'Notifications'), Bell],
    ['traffic', t('统计', 'Analytics'), ChartColumn],
    ['imports', t('批量导入', 'Import'), FileInput],
    ['showcase', t('扩展', 'Extensions'), PanelsTopLeft],
    ['trash', label('trash'), Trash2],
    ['settings', label('settings'), Settings2],
  ] as const
  const visible = items.slice(0, 20)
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
      await refresh()
    })
  return (
    <div className='dashboard'>
      <aside>
        <Logo />
        <nav>
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => {
                setTab(key)
                page(0)
                filterBy('all')
                setItems([])
                select([])
                setQuery('')
                setError('')
              }}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </nav>
        <div className='bottom'>
          <a href='/' target='_blank' rel='noreferrer'>
            {site.name}
            <ArrowUpRight size={15} />
          </a>
          <div className='row'>
            <button
              className='icon'
              aria-label={label('switch')}
              onClick={toggle}
            >
              <Languages size={16} />
            </button>
            <Theme lang={lang} />
            <button
              className='icon'
              aria-label={label('account')}
              onClick={() =>
                run(async () => {
                  await api('auth/logout', 'POST')
                  setItems([])
                  await refresh()
                })
              }
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <main>
        <div className='row between'>
          <h1>{nav.find(n => n[0] === tab)?.[1]}</h1>
          {kind && (
            <button
              className='primary'
              onClick={() =>
                setActive({ initial: makeDraft(site.locale, tab) })
              }
            >
              <Plus size={16} />
              {label('new')}
            </button>
          )}
        </div>
        {error && <p role='alert'>{error}</p>}
        {tab === 'showcase' ? (
          <Suspense fallback='…'>
            <Showcase lang={lang} />
          </Suspense>
        ) : tab === 'imports' ? (
          <Suspense fallback='…'>
            <Imports lang={lang} site={site} />
          </Suspense>
        ) : tab === 'traffic' ? (
          <Traffic lang={lang} />
        ) : tab === 'comments' || tab === 'inbox' ? (
          <Moderation key={tab} inbox={tab === 'inbox'} lang={lang} />
        ) : tab === 'groups' ? (
          <Groups lang={lang} />
        ) : tab === 'media' ? (
          <Library lang={lang} />
        ) : tab === 'settings' ? (
          <>
            <form
              key={JSON.stringify(site)}
              className='stack'
              onSubmit={event => {
                event.preventDefault()
                const input = Object.fromEntries(
                  new FormData(event.currentTarget)
                )
                run(async () => {
                  await api('settings', 'PUT', { ...site, ...input })
                  await refresh()
                })
              }}
            >
              <label>
                {t('站点名称', 'Site name')}
                <input name='name' defaultValue={site.name} required />
              </label>
              <label>
                {t('作者', 'Author')}
                <input name='author' defaultValue={site.author} required />
              </label>
              <label>
                {t('文章链接模板', 'Post permalink pattern')}
                <input
                  name='post_pattern'
                  defaultValue={site.post_pattern}
                  required
                  maxLength={120}
                />
                <small>
                  {t(
                    '发布时生效，末尾使用 {slug}，可选 {year}、{month}、{day}。',
                    'Applied on publication. End with {slug}. Optional segments include {year}, {month} and {day}.'
                  )}
                </small>
              </label>
              <label>
                {t('首页布局', 'Homepage')}
                <select name='layout' defaultValue={site.layout}>
                  <option value='index'>{t('目次', 'Index')}</option>
                  <option value='list'>{t('摘要', 'List')}</option>
                  <option value='journal'>{t('图文', 'Journal')}</option>
                </select>
              </label>
              <button className='primary'>{t('保存', 'Save')}</button>
            </form>
            <Account lang={lang} signedOut={() => run(refresh)} />
            <Tokens lang={lang} />
            <BackupPanel
              lang={lang}
              empty={empty && !locals.length}
              refresh={refresh}
            />
          </>
        ) : (
          <>
            <div className='row wrap filters'>
              <input
                maxLength={220}
                type='search'
                placeholder={label('search')}
                value={query}
                onChange={e => {
                  page(0)
                  setQuery(e.target.value)
                }}
              />
              <select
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
                <option value='private'>{t('私密', 'Private')}</option>
                <option value='password'>
                  {t('密码保护', 'Password protected')}
                </option>
                <option value='public'>{t('公开', 'Public')}</option>
                <option value='unlisted'>{t('不公开列出', 'Unlisted')}</option>
                <option value='en'>English</option>
                <option value='zh-CN'>简体中文</option>
              </select>
              <select
                aria-label={t('排序', 'Sort')}
                value={sort}
                onChange={e => {
                  page(0)
                  order(e.target.value)
                }}
              >
                <option value='updated'>{t('最近修改', 'Last edited')}</option>
                <option value='title'>{t('标题', 'Title')}</option>
                <option value='published'>
                  {t('发布时间', 'Publication date')}
                </option>
              </select>
            </div>
            {!!selected.length && (
              <div className='row wrap'>
                <button onClick={() => select(visible.map(v => v.id))}>
                  {t('全选本页', 'Select page')} · {selected.length}
                </button>
                <button onClick={() => select([])}>{t('取消', 'Clear')}</button>
                {tab === 'trash' ? (
                  <>
                    <button onClick={() => batch('restore')}>
                      {label('restore')}
                    </button>
                    <button onClick={() => batch('purge')}>
                      {t('永久删除', 'Delete permanently')}
                    </button>
                  </>
                ) : (
                  <button onClick={() => batch('trash')}>
                    {label('remove')}
                  </button>
                )}
              </div>
            )}
            {locals
              .filter(
                d =>
                  !offset &&
                  d.kind === tab &&
                  ['all', 'draft', d.locale].includes(filter) &&
                  d.title.includes(query)
              )
              .map(d => (
                <div className='entry' key={d.id}>
                  <button
                    className='entryTitle'
                    onClick={() => setActive({ initial: d, local: d })}
                  >
                    {d.title || t('未命名', 'Untitled')}
                  </button>
                  <small>{t('仅本机', 'On device')}</small>
                </div>
              ))}
            {visible.length === 0 && !locals.some(d => d.kind === tab) && (
              <div className='empty'>
                {label(query ? 'noResults' : 'empty')}
              </div>
            )}
            {visible.map(d => (
              <div className='entry' key={d.id}>
                <input
                  type='checkbox'
                  aria-label={
                    t('选择 ', 'Select ') + (d.title || d.slug || d.id)
                  }
                  checked={selected.includes(d.id)}
                  onChange={e =>
                    select(
                      e.target.checked
                        ? [...selected, d.id]
                        : selected.filter(id => id !== d.id)
                    )
                  }
                />
                <button
                  className='entryTitle'
                  disabled={!!d.trashed_at}
                  onClick={() =>
                    run(async () => {
                      const [initial, local] = await Promise.all([
                        api<Draft>('posts/' + d.id),
                        get<Draft>('draft:' + d.id).catch(() => {
                          throw new Error('localRead')
                        }),
                      ])
                      setActive({ initial, local })
                    })
                  }
                >
                  {d.title || d.slug || t('未命名', 'Untitled')}
                </button>
                <small>{d.locale}</small>
                <small>
                  {label(
                    !d.path
                      ? 'draft'
                      : d.published_at! > Date.now()
                        ? 'scheduled'
                        : d.version !== d.published_version
                          ? 'edited'
                          : 'published'
                  )}
                </small>
                <small>{new Date(d.updated_at).toLocaleDateString(lang)}</small>
                {!d.trashed_at && !d.translated && (
                  <button
                    className='icon'
                    aria-label={label('translate')}
                    onClick={() =>
                      setActive({
                        initial: makeDraft(
                          d.locale === 'en' ? 'zh-CN' : 'en',
                          d.kind,
                          d.content_id
                        ),
                      })
                    }
                  >
                    <Languages size={15} />
                  </button>
                )}
                <button
                  className='icon'
                  aria-label={label(d.trashed_at ? 'restore' : 'remove')}
                  onClick={() =>
                    run(async () => {
                      await api(
                        'posts/' +
                          d.id +
                          (d.trashed_at ? '/restore' : '/trash'),
                        'POST'
                      )
                      await refresh()
                    })
                  }
                >
                  {d.trashed_at ? label('restore') : <Trash2 size={15} />}
                </button>
              </div>
            ))}
            <Pager
              lang={lang}
              offset={offset}
              set={page}
              more={items.length > 20}
            />
          </>
        )}
      </main>
    </div>
  )
}
