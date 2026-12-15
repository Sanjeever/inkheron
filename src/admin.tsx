import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { entries, get } from 'idb-keyval'
import { Account, UnusedImages } from './client/account'
import { Groups } from './client/groups'
import { Moderation } from './client/moderation'
import { Traffic } from './client/traffic'
import { Tokens } from './client/tokens'
import Library from './client/library'
import { Pager, usePager } from './client/pager'
import { BackupPanel } from './client/backup-panel'
import { useTranslation } from 'react-i18next'
import { adminI18n } from './client/i18n'
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Languages,
  LogOut,
  Plus,
  Search,
  Settings2,
  Trash2,
  Images,
  Ellipsis,
  MessagesSquare,
  Menu,
  X,
} from 'lucide-react'
import { api, explain } from './client/api'
import { Login } from './client/login'
import {
  Logo,
  Select,
  words,
  Theme,
  visibilityLabels,
  useNavigationMenu,
} from './shared/ui'
import {
  makeDraft,
  type Draft,
  type Entry,
  type EntrySummary,
  type Locale,
  type SiteInfo,
} from './shared/content'

const Editor = lazy(() => import('./client/editor'))
const Imports = lazy(() => import('./client/imports'))
const Showcase = lazy(() => import('./client/showcase'))
type Status = {
  site: (SiteInfo & { comments_enabled: number }) | null
  authenticated: boolean
  sample: boolean
}
declare module '@tanstack/react-router' {
  interface HistoryState {
    fromList?: boolean
    blank?: Pick<Draft, 'id' | 'content_id' | 'kind' | 'locale'>
  }
}
export function Admin() {
  const [lang, setLang] = useState<Locale>('en')
  const [status, setStatus] = useState<Status>()
  const [items, setItems] = useState<EntrySummary[]>([])
  const [locals, setLocals] = useState<Draft[]>([])
  const { tab = 'post', edit, section = 'site' } = useSearch({ from: '/admin' })
  const navigate = useNavigate({ from: '/admin' })
  const router = useRouter()
  const { menu, setMenu, menuButton, navigation, closeMenu } =
    useNavigationMenu('(max-width: 760px)')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [filter, filterBy] = useState('all')
  const [sort, order] = useState('updated')
  const { offset, page, size } = usePager(
    width => (width < 1150 ? 68 : 52),
    240,
    318
  )
  const [selected, select] = useState<string[]>([])
  const [revision, reload] = useState(0)
  const [empty, isEmpty] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(
    'idle'
  )
  const kind = tab === 'post' || tab === 'note' || tab === 'page'
  const editorId = kind ? edit : undefined
  const [active, setActive] = useState<{ initial: Draft; local?: Draft }>()
  const [error, setError] = useState('')
  const t = words(lang)
  const access = visibilityLabels(lang)
  const { t: label } = useTranslation(undefined, { i18n: adminI18n, lng: lang })
  function openDraft(target: string | Draft) {
    if (typeof target === 'string') {
      void navigate({
        search: { tab, edit: target },
        state: { fromList: true },
      })
      return
    }
    const { id, content_id, kind, locale } = target
    setActive({ initial: target })
    void navigate({
      search: { tab, edit: id },
      state: { fromList: true, blank: { id, content_id, kind, locale } },
    })
  }
  function closeEditor() {
    if (router.history.location.state.fromList) router.history.back()
    else void navigate({ search: { tab }, replace: true })
  }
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
    if (status.authenticated) reload(v => v + 1)
    else setLocals([])
  }
  useEffect(() => {
    if (!status?.authenticated || editorId) return
    let current = true
    entries<string, Draft>()
      .then(local => {
        if (current)
          setLocals(
            local
              .filter(
                ([key, item]) => key.startsWith('draft:') && !item.version
              )
              .map(([, item]) => item)
          )
      })
      .catch(() => {
        if (current) setError(explain(lang, new Error('localRead')))
      })
    return () => {
      current = false
    }
  }, [status?.authenticated, editorId])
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
  useEffect(() => select([]), [size])
  useEffect(() => {
    setMenu(false)
    page(0)
    filterBy('all')
    setItems([])
    select([])
    setQuery('')
    setError('')
    setSaveState('idle')
  }, [tab, section])
  useEffect(() => {
    if (!status?.authenticated || !editorId) {
      setActive(undefined)
      return
    }
    if (active?.initial.id === editorId) return
    let current = true
    setError('')
    async function load(id: string) {
      const local = await get<Draft>('draft:' + id).catch(() => {
        throw new Error('localRead')
      })
      const blank = router.history.location.state.blank
      const initial =
        local?.version === 0
          ? local
          : await api<Entry>('posts/' + id).catch(e => {
              if (
                !local &&
                blank?.id === id &&
                e instanceof Error &&
                e.message === 'missing'
              ) {
                return {
                  ...makeDraft(blank.locale, blank.kind, blank.content_id),
                  id,
                }
              }
              throw e
            })
      if (
        initial.kind !== tab ||
        ('trashed_at' in initial && initial.trashed_at)
      )
        throw new Error('missing')
      if (current) setActive({ initial, local })
    }
    load(editorId).catch(e => {
      if (current) setError(explain(lang, e))
    })
    return () => {
      current = false
    }
  }, [editorId, tab, status?.authenticated])
  useEffect(() => {
    if (!status?.authenticated || editorId) return
    select([])
    let current = true
    if (tab === 'settings') {
      isEmpty(false)
      if (section !== 'backup') return
      run(async () => {
        const rows = await api<EntrySummary[]>('posts')
        if (current) isEmpty(!rows.length)
      })
      return () => {
        current = false
      }
    }
    if (!kind && tab !== 'trash') return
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
  }, [
    revision,
    tab,
    filter,
    sort,
    query,
    offset,
    status?.authenticated,
    editorId,
    section,
  ])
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
  if (editorId && active?.initial.id !== editorId)
    return (
      <main className='center'>
        {error ? (
          <div className='stack'>
            <p role='alert'>{error}</p>
            <button className='secondary' onClick={closeEditor}>
              {t('返回', 'Back')}
            </button>
          </div>
        ) : (
          t('加载编辑器…', 'Loading editor…')
        )}
      </main>
    )
  if (editorId && active)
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
          commentsEnabled={!!site.comments_enabled}
          local={active.local}
          close={closeEditor}
        />
      </Suspense>
    )
  const primary = [
    ['post', label('post'), BookOpen],
    ['page', label('page'), FileText],
    ['media', t('媒体库', 'Media'), Images],
    ['comments', t('评论', 'Comments'), MessagesSquare],
    ['settings', label('settings'), Settings2],
  ] as const
  const showcaseTitle = t('项目、唱片与简介', 'Projects, albums & profile')
  const secondary = [
    ['note', label('note'), 'post'],
    ['groups', t('标签与合集', 'Tags & series'), 'post'],
    ['trash', label('trash'), 'post'],
    ['showcase', showcaseTitle, 'page'],
    ['imports', t('批量导入', 'Import'), 'settings'],
    ['traffic', t('统计', 'Analytics'), 'settings'],
  ] as const
  const child = secondary.find(([key]) => key === tab)
  const parent =
    child?.[2] ??
    (tab === 'comments' && !site.comments_enabled ? 'settings' : tab)
  const visible = items.slice(0, size)
  const localItems = locals.filter(
    d =>
      !offset &&
      d.kind === tab &&
      ['all', 'draft', d.locale].includes(filter) &&
      [d.title, d.tags, d.slug].some(s =>
        s.toLowerCase().includes(query.toLowerCase())
      )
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
      await refresh()
    })
  return (
    <div className='dashboard'>
      <aside
        onKeyDown={e => {
          if (e.key === 'Escape') closeMenu()
        }}
      >
        <Logo />
        <button
          ref={menuButton}
          className='icon menuToggle'
          aria-label={t('导航菜单', 'Navigation menu')}
          aria-expanded={menu}
          aria-controls='admin-nav'
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav
          ref={navigation}
          id='admin-nav'
          aria-label={t('后台导航', 'Admin navigation')}
        >
          {primary
            .filter(([key]) => key !== 'comments' || site.comments_enabled)
            .map(([key, label, Icon]) => (
              <Link
                key={key}
                to='/admin'
                search={{ tab: key }}
                activeOptions={{ exact: true }}
                aria-current={
                  tab === key ? 'page' : parent === key ? 'location' : undefined
                }
                onClick={closeMenu}
              >
                <Icon size={16} />
                {label}
              </Link>
            ))}
        </nav>
        <div className='bottom'>
          <a href='/' target='_blank' rel='noreferrer'>
            <span>{site.name}</span>
            <ArrowUpRight size={15} />
          </a>
          <div className='row'>
            <button
              className='icon'
              aria-label={label('switch')}
              title={label('switch')}
              onClick={toggle}
            >
              <Languages size={16} />
            </button>
            <Theme lang={lang} />
            <button
              className='icon'
              aria-label={label('account')}
              title={label('account')}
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
      <main key={tab}>
        <div className='row between'>
          <h1>{child?.[1] ?? primary.find(n => n[0] === tab)?.[1]}</h1>
          <div className='row'>
            {tab === 'post' && (
              <>
                <button
                  className='icon'
                  popoverTarget='post-options'
                  aria-label={t('管理文章', 'Manage posts')}
                  title={t('管理文章', 'Manage posts')}
                >
                  <Ellipsis size={18} />
                </button>
                <div id='post-options' popover='auto' className='editorOptions'>
                  {secondary
                    .filter(item => item[2] === 'post')
                    .map(([key, title]) => (
                      <Link
                        className='icon'
                        key={key}
                        to='/admin'
                        search={{ tab: key }}
                      >
                        {title}
                      </Link>
                    ))}
                </div>
              </>
            )}
            {kind && (
              <button
                className='primary'
                onClick={() => openDraft(makeDraft(site.locale, tab))}
              >
                <Plus size={16} />
                {tab === 'post' ? t('写文章', 'Write post') : label('new')}
              </button>
            )}
          </div>
        </div>
        {tab === 'page' && (
          <div className='sectionTabs settingsNav'>
            <Link to='/admin' search={{ tab: 'showcase' }}>
              {showcaseTitle}
            </Link>
          </div>
        )}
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
        ) : tab === 'comments' ? (
          <Moderation lang={lang} configured={refresh} />
        ) : tab === 'groups' ? (
          <Groups lang={lang} defaultLocale={site.locale} />
        ) : tab === 'media' ? (
          <Library lang={lang} />
        ) : tab === 'settings' ? (
          <>
            <div
              className='sectionTabs settingsNav'
              role='navigation'
              aria-label={label('settings')}
            >
              {(
                [
                  ['site', t('站点', 'Site')],
                  ['account', t('账户', 'Account')],
                  ['tokens', t('API 令牌', 'API tokens')],
                  ['images', t('图片清理', 'Cleanup')],
                  ['backup', t('备份', 'Backup')],
                ] as const
              ).map(([key, title]) => (
                <Link
                  key={key}
                  to='/admin'
                  search={{ tab: 'settings', section: key }}
                  aria-current={section === key ? 'page' : undefined}
                >
                  {title}
                </Link>
              ))}
            </div>
            <div className='settingsBody' key={section}>
              {section === 'site' ? (
                <form
                  key={JSON.stringify(site)}
                  onChange={() => setSaveState('idle')}
                  onSubmit={event => {
                    event.preventDefault()
                    const input = Object.fromEntries(
                      new FormData(event.currentTarget)
                    )
                    run(async () => {
                      setSaveState('saving')
                      try {
                        const saved = await api<SiteInfo>('settings', 'PUT', {
                          ...site,
                          ...input,
                        })
                        setStatus(
                          current =>
                            current && {
                              ...current,
                              site: { ...site, ...saved },
                            }
                        )
                        setSaveState('saved')
                      } catch (e) {
                        setSaveState('idle')
                        throw e
                      }
                    })
                  }}
                >
                  <fieldset className='stack' disabled={saveState === 'saving'}>
                    <div className='pair'>
                      <label>
                        {t('站点名称', 'Site name')}
                        <input
                          name='name'
                          defaultValue={site.name}
                          required
                          maxLength={80}
                        />
                      </label>
                      <label>
                        {t('作者', 'Author')}
                        <input
                          name='author'
                          defaultValue={site.author}
                          required
                          maxLength={80}
                        />
                      </label>
                    </div>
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
                      <Select name='layout' defaultValue={site.layout}>
                        <option value='index'>{t('目次', 'Index')}</option>
                        <option value='list'>{t('摘要', 'List')}</option>
                        <option value='journal'>{t('图文', 'Journal')}</option>
                      </Select>
                    </label>
                    <div className='row'>
                      <button
                        className='primary'
                        disabled={saveState === 'saved'}
                        aria-live='polite'
                      >
                        {saveState === 'saving'
                          ? t('保存中…', 'Saving…')
                          : saveState === 'saved'
                            ? t('已保存', 'Saved')
                            : t('保存', 'Save')}
                      </button>
                      {status.sample && (
                        <button
                          type='button'
                          className='secondary danger'
                          onClick={() =>
                            run(async () => {
                              if (
                                (await entries<string, Draft>()).some(([key]) =>
                                  key.startsWith('draft:')
                                )
                              )
                                throw new Error('unsynced')
                              if (
                                !confirm(
                                  t(
                                    '永久删除未修改的示例内容、关联评论和未被使用的示例图片？请先同步其他设备上的修改。',
                                    'Permanently delete unchanged samples, their comments and unused sample images? Sync edits on other devices first.'
                                  )
                                )
                              )
                                return
                              await api('sample', 'DELETE')
                              await refresh()
                            })
                          }
                        >
                          {t('清理示例内容', 'Remove sample content')}
                        </button>
                      )}
                    </div>
                  </fieldset>
                  <div className='siteTools'>
                    {!site.comments_enabled && (
                      <Link to='/admin' search={{ tab: 'comments' }}>
                        {t('评论', 'Comments')}
                        <ArrowUpRight size={14} />
                      </Link>
                    )}
                    {secondary
                      .filter(item => item[2] === 'settings')
                      .map(([key, title]) => (
                        <Link key={key} to='/admin' search={{ tab: key }}>
                          {title}
                          <ArrowUpRight size={14} />
                        </Link>
                      ))}
                  </div>
                </form>
              ) : section === 'account' ? (
                <Account lang={lang} signedOut={() => run(refresh)} />
              ) : section === 'tokens' ? (
                <Tokens lang={lang} />
              ) : section === 'images' ? (
                <UnusedImages lang={lang} />
              ) : (
                <BackupPanel
                  lang={lang}
                  empty={empty && !locals.length}
                  refresh={refresh}
                />
              )}
            </div>
          </>
        ) : (
          <>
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
                        {key === 'password' ? t('密码保护', 'Password') : title}
                      </option>
                    ))}
                  </optgroup>
                  <option value='en'>English</option>
                  <option value='zh-CN'>简体中文</option>
                </Select>
                <Select
                  aria-label={t('排序', 'Sort')}
                  value={sort}
                  onChange={e => {
                    page(0)
                    order(e.target.value)
                  }}
                >
                  <option value='updated'>
                    {t('最近修改', 'Last edited')}
                  </option>
                  <option value='title'>{t('标题', 'Title')}</option>
                  <option value='published'>
                    {t('发布时间', 'Published')}
                  </option>
                </Select>
              </div>
              {!!selected.length && (
                <div className='row wrap bulkActions'>
                  <button onClick={() => select(visible.map(v => v.id))}>
                    {t('全选本页', 'Select page')} · {selected.length}
                  </button>
                  <button onClick={() => select([])}>
                    {t('取消', 'Clear')}
                  </button>
                  {tab === 'trash' ? (
                    <>
                      <button onClick={() => batch('restore')}>
                        {label('restore')}
                      </button>
                      <button className='danger' onClick={() => batch('purge')}>
                        {t('永久删除', 'Delete permanently')}
                      </button>
                    </>
                  ) : (
                    <button className='danger' onClick={() => batch('trash')}>
                      {label('remove')}
                    </button>
                  )}
                </div>
              )}
            </div>
            {localItems.map(d => (
              <div className='entry' key={d.id}>
                <button className='entryTitle' onClick={() => openDraft(d.id)}>
                  {d.title || t('未命名', 'Untitled')}
                </button>
                <small>{t('仅本机', 'On device')}</small>
              </div>
            ))}
            {visible.length === 0 && !localItems.length && !error && (
              <div className='empty' role='status'>
                {loading
                  ? t('加载中…', 'Loading…')
                  : label(query || filter !== 'all' ? 'noResults' : 'empty')}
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
                      <small lang={d.locale}>
                        {d.locale === 'en' ? 'English' : '中文'}
                      </small>
                      <small
                        className='entryAccess'
                        title={t('访问权限', 'Visibility')}
                      >
                        {d.path
                          ? access[d.visibility]
                          : t('仅作者', 'Author only')}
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
                    {!d.trashed_at && !d.translated && (
                      <button
                        className='icon'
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
                      className={d.trashed_at ? 'icon' : 'icon danger'}
                      aria-label={label(d.trashed_at ? 'restore' : 'remove')}
                      title={label(d.trashed_at ? 'restore' : 'remove')}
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
        )}
      </main>
    </div>
  )
}
