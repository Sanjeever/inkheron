import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { AdminStartup } from './admin-startup'
import { UnusedImages } from './client/unused-images'
import Library from './client/library'
import { Settings } from './client/settings'
import { EntryList, useEntryFilters } from './client/entry-list'
import { useDraftLoader } from './client/draft-loader'
import { useTranslation } from 'react-i18next'
import { adminI18n } from './client/i18n'
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Languages,
  LogOut,
  Plus,
  Settings2,
  Trash2,
  Images,
  Menu,
  X,
} from 'lucide-react'
import { api } from './client/api'
import { useAdminAction } from './client/admin-action'
import { Login } from './client/login'
import { Logo, words, Theme, useNavigationMenu } from './shared/ui'
import { makeDraft, type Locale, type SiteInfo } from './shared/content'

const Editor = lazy(() => import('./client/editor'))
const Imports = lazy(() => import('./client/imports'))
type Status = {
  site: SiteInfo | null
  authenticated: boolean
  needs_secret: boolean
}
export function Admin() {
  const [lang, setLang] = useState<Locale>('en')
  const [status, setStatus] = useState<Status>()
  const [bilingual, setBilingual] = useState(false)
  const { tab = 'post', section = 'site' } = useSearch({ from: '/admin' })
  const { menu, setMenu, menuButton, navigation, closeMenu } =
    useNavigationMenu('(max-width: 760px)')
  const kind = tab === 'post' || tab === 'page'
  const { error, setError, run } = useAdminAction(lang)
  const t = words(lang)
  const { t: label } = useTranslation(undefined, { i18n: adminI18n, lng: lang })
  const { locals, active, openDraft, closeEditor, editorId } = useDraftLoader(
    !!status?.authenticated,
    lang,
    setError
  )
  const filters = useEntryFilters(tab, section)
  function toggle() {
    const next = lang === 'en' ? 'zh-CN' : 'en'
    localStorage.setItem('admin_lang', next)
    setLang(next)
  }
  async function refresh() {
    const status = await api<Status>('auth/status')
    setStatus(status)
  }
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
  useEffect(() => {
    setMenu(false)
    setError('')
  }, [tab, section, editorId])
  if (!status)
    return error ? (
      <main className='grid min-h-svh place-items-center px-6 py-17'>
        <p role='alert'>{error}</p>
      </main>
    ) : (
      <AdminStartup lang={lang} />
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
  if (editorId && active?.initial.id !== editorId)
    return (
      <main className='grid min-h-svh place-items-center px-6 py-17'>
        {error ? (
          <div className='stack'>
            <p role='alert'>{error}</p>
            <button className='button button--secondary' onClick={closeEditor}>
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
          <main className='grid min-h-svh place-items-center px-6 py-17'>
            {t('加载编辑器…', 'Loading editor…')}
          </main>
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
          className='button button--icon menu-toggle'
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
              className='button button--icon'
              aria-label={label('switch')}
              title={label('switch')}
              onClick={toggle}
            >
              <Languages size={16} />
            </button>
            <Theme lang={lang} />
            <button
              className='button button--icon'
              aria-label={label('account')}
              title={label('account')}
              onClick={() =>
                run(async () => {
                  await api('auth/logout', 'POST')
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
                className='button button--icon'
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
                className='button button--primary'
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
          <Settings
            key={section}
            section={section}
            site={site}
            lang={lang}
            bilingual={bilingual}
            setBilingual={setBilingual}
            hasLocalDrafts={!!locals.length}
            refresh={refresh}
            updateSite={site =>
              setStatus(current => current && { ...current, site })
            }
          />
        ) : (
          <EntryList
            lang={lang}
            site={site}
            tab={tab}
            bilingual={bilingual}
            locals={locals}
            openDraft={openDraft}
            filters={filters}
          />
        )}
      </main>
    </div>
  )
}
