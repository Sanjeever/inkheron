import { lazy, Suspense, useEffect, useState } from 'react'
import { entries, get } from 'idb-keyval'
import { Account } from './client/account'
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
type Status = { site: SiteInfo | null; authenticated: boolean }
type Tab = Draft['kind'] | 'trash' | 'settings'
export function Admin() {
  const [lang, setLang] = useState<Locale>('en')
  const [status, setStatus] = useState<Status>()
  const [items, setItems] = useState<EntrySummary[]>([])
  const [locals, setLocals] = useState<Draft[]>([])
  const [tab, setTab] = useState<Tab>('post')
  const [query, setQuery] = useState('')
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
      const posts = await api<EntrySummary[]>('posts')
      setItems(posts)
      const ids = new Set(posts.map(item => item.id))
      const local = await entries<string, Draft>()
      setLocals(
        local
          .filter(
            ([key, item]) => key.startsWith('draft:') && !ids.has(item.id)
          )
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
    ['trash', label('trash'), Trash2],
    ['settings', label('settings'), Settings2],
  ] as const
  const visible = items.filter(
    d =>
      (tab === 'trash' ? d.trashed_at : !d.trashed_at && d.kind === tab) &&
      [d.title, d.slug, d.tags]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase())
  )
  const counts = new Map<string, number>()
  for (const d of items)
    counts.set(d.content_id, (counts.get(d.content_id) ?? 0) + 1)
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
          {tab !== 'settings' && tab !== 'trash' && (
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
        {tab === 'settings' ? (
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
            <BackupPanel
              lang={lang}
              empty={!items.length && !locals.length}
              refresh={refresh}
            />
          </>
        ) : (
          <>
            <input
              className='filter'
              type='search'
              placeholder={label('search')}
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {locals
              .filter(d => d.kind === tab)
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
                {!d.trashed_at && counts.get(d.content_id) === 1 && (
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
          </>
        )}
      </main>
    </div>
  )
}
