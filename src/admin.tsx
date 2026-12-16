import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { entries, get } from 'idb-keyval'
import { Account, UnusedImages } from './client/account'
import Library from './client/library'
import { Pager, usePager } from './client/pager'
import { BackupPanel } from './client/backup-panel'
import { NavigationFields } from './client/navigation'
import { orderedMenu } from './shared/paths'
import {
  SiteIconField,
  uploadIcons,
  type IconChanges,
} from './client/site-icons'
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
  type MenuItem,
  type MenuPage,
} from './shared/content'

const Editor = lazy(() => import('./client/editor'))
const Imports = lazy(() => import('./client/imports'))
const build = import.meta.env.INKHERON_BUILD as {
  commit: string
  time: string
} | null
type Status = {
  site: SiteInfo | null
  authenticated: boolean
  needs_secret: boolean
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
  const [menuPages, setMenuPages] = useState<MenuPage[]>()
  const [menuItems, setMenuItems] = useState<MenuItem[]>()
  const [bilingual, setBilingual] = useState(false)
  const [icons, setIcons] = useState<IconChanges>({})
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
  const kind = tab === 'post' || tab === 'page'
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
    setBilingual(localStorage.getItem('inkheron.bilingual') === 'true')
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
    setIcons({})
    setMenuPages(undefined)
    setMenuItems(undefined)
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
      if (section === 'navigation')
        run(async () => {
          const rows = await api<MenuPage[]>('settings/pages')
          if (current) setMenuPages(rows)
        })
      if (section === 'data')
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
  if (!status)
    return (
      <main className='center'>
        {error ? (
          <p role='alert'>{error}</p>
        ) : (
          <div className='startup logo' role='status'>
            <span aria-hidden='true'>
              <img src='/heron.svg' width='44' height='44' alt='' />
            </span>
            InkHeron
            <span className='sr-only'>{t('加载中…', 'Loading…')}</span>
          </div>
        )}
      </main>
    )
  if (!status.site || !status.authenticated)
    return (
      <Login
        lang={lang}
        setup={!status.site}
        missing={status.needs_secret}
        toggle={toggle}
        done={refresh}
      />
    )
  const site = status.site
  const imageField = (field: keyof IconChanges) => (
    <SiteIconField
      key={field}
      lang={lang}
      field={field}
      saved={site[field]}
      value={icons[field]}
      change={value => {
        setError('')
        setSaveState('idle')
        setIcons(current => ({
          ...current,
          [field]: value,
        }))
      }}
    />
  )
  const showLanguages =
    bilingual ||
    items.some(d => d.locale !== site.locale || d.translated) ||
    filter === 'en' ||
    filter === 'zh-CN'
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
          showLanguage={bilingual || active.initial.locale !== site.locale}
          initial={active.initial}
          local={active.local}
          close={closeEditor}
        />
      </Suspense>
    )
  const primary = [
    ['post', label('post'), BookOpen],
    ['page', label('page'), FileText],
    ['media', t('媒体库', 'Media'), Images],
    ['settings', label('settings'), Settings2],
  ] as const
  const parent = tab === 'trash' ? 'post' : tab === 'imports' ? 'settings' : tab
  const title =
    tab === 'trash'
      ? label('trash')
      : tab === 'imports'
        ? t('批量导入', 'Import')
        : primary.find(n => n[0] === tab)?.[1]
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
          {primary.map(([key, label, Icon]) => (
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
          <h1>{title}</h1>
          <div className='row'>
            {kind && (
              <Link
                className='icon'
                to='/admin'
                search={{ tab: 'trash' }}
                aria-label={label('trash')}
                title={label('trash')}
              >
                <Trash2 size={16} />
              </Link>
            )}
            {tab === 'media' && (
              <Link
                to='/admin'
                search={{
                  tab: 'media',
                  section: section === 'images' ? undefined : 'images',
                }}
              >
                {section === 'images'
                  ? t('所有图片', 'All images')
                  : t('图片清理', 'Cleanup')}
              </Link>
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
        {error && <p role='alert'>{error}</p>}
        {tab === 'imports' ? (
          <Suspense fallback='…'>
            <Imports lang={lang} site={site} />
          </Suspense>
        ) : tab === 'media' ? (
          section === 'images' ? (
            <UnusedImages lang={lang} />
          ) : (
            <Library lang={lang} />
          )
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
                  ['navigation', t('导航', 'Navigation')],
                  ['account', t('账户', 'Account')],
                  ['data', t('数据', 'Data')],
                  ['advanced', t('高级', 'Advanced')],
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
              {section === 'site' ||
              section === 'navigation' ||
              section === 'advanced' ? (
                <form
                  key={JSON.stringify(site)}
                  onChange={() => setSaveState('idle')}
                  onSubmit={event => {
                    event.preventDefault()
                    const { translations, show_attribution, ...input } =
                      Object.fromEntries(new FormData(event.currentTarget))
                    run(async () => {
                      setSaveState('saving')
                      try {
                        const images =
                          section === 'site'
                            ? await uploadIcons(icons, setIcons)
                            : {}
                        const saved = await api<SiteInfo>('settings', 'PUT', {
                          ...site,
                          ...input,
                          ...images,
                          show_attribution:
                            section === 'site'
                              ? Number(!!show_attribution)
                              : site.show_attribution,
                          ...(section === 'navigation' && menuItems
                            ? { navigation: menuItems }
                            : {}),
                        })
                        setIcons({})
                        setStatus(
                          current =>
                            current && {
                              ...current,
                              site: { ...site, ...saved },
                            }
                        )
                        if (section === 'advanced') {
                          localStorage.setItem(
                            'inkheron.bilingual',
                            String(!!translations)
                          )
                          setBilingual(!!translations)
                        }
                        setSaveState('saved')
                      } catch (e) {
                        setSaveState('idle')
                        throw e
                      }
                    })
                  }}
                >
                  <fieldset className='stack' disabled={saveState === 'saving'}>
                    {section === 'site' ? (
                      <>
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
                        {imageField('logo_id')}
                        <label className='row'>
                          <input
                            type='checkbox'
                            name='show_attribution'
                            defaultChecked={!!site.show_attribution}
                          />
                          {t(
                            '在页脚显示「使用 InkHeron 构建」',
                            'Show “Built with InkHeron” in the footer'
                          )}
                        </label>
                        <details>
                          <summary>
                            {t('首页与页脚', 'Homepage and footer')}
                          </summary>
                          <div className='stack'>
                            {imageField('avatar_id')}
                            <label>
                              {t('首页简介', 'Homepage bio')}
                              <textarea
                                rows={2}
                                name='bio'
                                maxLength={280}
                                defaultValue={site.bio}
                              />
                            </label>
                            <label>
                              {t('页脚文字', 'Footer text')}
                              <input
                                name='footer'
                                maxLength={160}
                                defaultValue={site.footer}
                                placeholder={'© ' + site.author}
                              />
                            </label>
                          </div>
                        </details>
                      </>
                    ) : section === 'navigation' ? (
                      menuPages && (
                        <NavigationFields
                          lang={lang}
                          pages={menuPages}
                          items={
                            menuItems ?? orderedMenu(site.navigation, menuPages)
                          }
                          change={value => {
                            setSaveState('idle')
                            setMenuItems(value)
                          }}
                        />
                      )
                    ) : (
                      <>
                        <label className='row'>
                          <input
                            type='checkbox'
                            name='translations'
                            defaultChecked={bilingual}
                          />
                          {t(
                            '在此设备显示双语写作工具',
                            'Show translation tools on this device'
                          )}
                        </label>
                      </>
                    )}
                    <div className='row'>
                      <button
                        className='primary'
                        disabled={
                          saveState === 'saved' ||
                          (section === 'navigation' && !menuItems)
                        }
                        aria-live='polite'
                      >
                        {saveState === 'saving'
                          ? t('保存中…', 'Saving…')
                          : saveState === 'saved'
                            ? t('已保存', 'Saved')
                            : t('保存', 'Save')}
                      </button>
                    </div>
                  </fieldset>
                  {section === 'advanced' && build && (
                    <small>
                      InkHeron{' '}
                      <code title={build.commit}>
                        {build.commit.slice(0, 8)}
                      </code>
                      {' · '}
                      <time dateTime={build.time}>
                        {new Date(build.time).toLocaleString(lang)}
                      </time>
                    </small>
                  )}
                </form>
              ) : section === 'account' ? (
                <Account lang={lang} signedOut={() => run(refresh)} />
              ) : (
                <div className='stack'>
                  <Link className='row' to='/admin' search={{ tab: 'imports' }}>
                    {t('批量导入', 'Import')}
                    <ArrowUpRight size={14} />
                  </Link>
                  <BackupPanel
                    lang={lang}
                    empty={empty && !locals.length}
                    refresh={refresh}
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <>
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
                    {(
                      ['draft', 'published', 'scheduled', 'edited'] as const
                    ).map(k => (
                      <option key={k} value={k}>
                        {label(k)}
                      </option>
                    ))}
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
                        <button
                          className='danger'
                          onClick={() => batch('purge')}
                        >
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
              <div className='empty' role='status'>
                {loading ? (
                  t('加载中…', 'Loading…')
                ) : tab === 'page' && !query && filter === 'all' && !offset ? (
                  <button
                    className='secondary'
                    onClick={() =>
                      openDraft({
                        ...makeDraft(site.locale, 'page'),
                        title: words(site.locale)('关于我', 'About me'),
                        slug: 'about',
                        markdown: words(site.locale)(
                          '你好，我是' +
                            site.author +
                            '。\n\n## 关于这个博客\n\n',
                          'Hi, I’m ' +
                            site.author +
                            '.\n\n## About this blog\n\n'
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
                      {showLanguages && (
                        <small lang={d.locale}>
                          {d.locale === 'en' ? 'English' : '中文'}
                        </small>
                      )}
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
                    {showLanguages && !d.trashed_at && !d.translated && (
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
