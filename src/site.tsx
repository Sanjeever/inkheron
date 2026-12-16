import { useEffect, useMemo, useRef, useState } from 'react'
import { ArticleTools } from './article-tools'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Languages,
  LayoutDashboard,
  Menu,
  Rss,
  Search,
  X,
} from 'lucide-react'
import type { Article, PublicItem, ReaderSite, Locale } from './shared/content'
import {
  prefix,
  splitTags,
  groupKey,
  siteIcon,
  orderedMenu,
} from './shared/paths'
import { Theme, words, Logo, useNavigationMenu } from './shared/ui'
import { defaultReading, ReadingSettings, ResumeReading } from './reading'
import { Archive, type ArchiveData } from './archive'
import { SearchDialog } from './search-dialog'

export type SiteData = {
  next?: string
  before?: string
  previous?: string
  site: ReaderSite
  lang: Locale
  path: string
  items: (PublicItem & { description?: string })[]
  archive?: ArchiveData
  group?: {
    title: string
    entries?: { name: string; total: number }[]
    posts?: PublicItem[]
  }
  article:
    | (Article & {
        html: string
      })
    | null
}
export function PublicSite({ data }: { data: SiteData | null }) {
  const [lang, setLang] = useState<Locale>('en')
  useEffect(() => {
    setLang(navigator.language.startsWith('zh') ? 'zh-CN' : 'en')
  }, [])
  const t = words(lang)
  if (!data)
    return (
      <main className='grid min-h-svh place-items-center px-6 py-17'>
        <div className='welcome flex flex-col items-center gap-7.5 text-center'>
          <Logo />
          <h1>{t('从第一篇文章开始', 'Start your publication')}</h1>
          <a href='/admin' className='button button--primary'>
            {t('创建博客', 'Set up InkHeron')} <ArrowRight size={16} />
          </a>
        </div>
      </main>
    )
  return <Paper {...data} />
}

function Paper({
  site,
  lang,
  path,
  items,
  article,
  next,
  before,
  previous,
  archive,
  group,
}: SiteData) {
  const t = words(lang)
  const base = prefix(lang, site.locale)
  const switchTo = article
    ? items.find(
        item => item.content_id === article?.content_id && item.locale !== lang
      )?.path
    : site.has_translation
      ? prefix(lang === 'en' ? 'zh-CN' : 'en', site.locale) +
        (path === '/archive' ? path : '/')
      : undefined
  const dialog = useRef<HTMLDialogElement>(null)
  const { menu, setMenu, menuButton, navigation, closeMenu } =
    useNavigationMenu('(max-width: 1140px)')
  const markup = useMemo(
    () => ({ __html: article?.html ?? '' }),
    [article?.html]
  )
  const viewer = useRef<HTMLDialogElement>(null)
  const [zoom, show] = useState<HTMLImageElement>()
  const [top, back] = useState(false)
  const [reading, setReading] = useState(defaultReading)
  const home = path === '/'
  const pages = items.filter(d => d.kind === 'page' && d.locale === lang)
  const byId = new Map(pages.map(p => [p.id, p]))
  const links = orderedMenu(site.navigation, pages).flatMap(item => {
    if ('url' in item)
      return item.location === 'header'
        ? [{ title: item.label, path: item.url }]
        : []
    const page = byId.get(item.page_id)
    return page && !item.hidden ? [{ title: page.title, path: page.path }] : []
  })
  const adminLabel = t('管理后台', 'Admin dashboard')
  const page = before?.startsWith('p') ? Number(before.slice(1)) : 0
  const prev = page > 1 ? 'p' + (page - 1) : previous
  const current = (href: string) =>
    path === href
      ? 'page'
      : href === '/tags' && path.startsWith(href + '/')
        ? 'location'
        : undefined
  const list: SiteData['items'] =
    group?.posts ?? items.filter(x => x.kind === 'post')
  const date = new Intl.DateTimeFormat(lang, {
    timeZone: site.timezone,
    year: archive ? undefined : 'numeric',
    month: 'short',
    day: 'numeric',
  }).format
  const year =
    home &&
    new Intl.DateTimeFormat('en', {
      timeZone: site.timezone,
      year: 'numeric',
    }).format
  function open() {
    setMenu(false)
    if (dialog.current?.open) dialog.current.querySelector('input')?.select()
    else dialog.current?.showModal()
  }
  useEffect(() => {
    document.documentElement.lang = lang
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!viewer.current?.open) open()
      }
    }
    const scroll = () => back(window.scrollY > 600)
    document.addEventListener('keydown', listener)
    window.addEventListener('scroll', scroll)
    return () => {
      document.removeEventListener('keydown', listener)
      window.removeEventListener('scroll', scroll)
    }
  }, [lang, article])
  return (
    <div className='reader' lang={lang}>
      <header className='mast relative m-auto grid max-w-[1180px] grid-cols-[auto_minmax(0,1fr)_74px_auto] items-center border-b border-line px-8 py-4'>
        <a className='logo' href={base + '/'} aria-current={current('/')}>
          <img src={siteIcon(site.logo_id)} width='26' height='26' alt='' />
          <span className='max-[1141px]:line-clamp-2'>{site.name}</span>
        </a>
        <div className='mast__tools col-start-3 row-start-1 mr-1 flex items-center justify-end gap-1 text-muted'>
          <button
            className='button button--icon'
            aria-label={t('搜索', 'Search')}
            title={t('搜索', 'Search')}
            onClick={open}
          >
            <Search size={17} />
          </button>
          {article && (
            <ReadingSettings value={reading} change={setReading} lang={lang} />
          )}
        </div>
        <div
          className='contents'
          onKeyDown={event => {
            if (event.key === 'Escape') closeMenu()
          }}
        >
          <button
            ref={menuButton}
            className='button button--icon menu-toggle'
            aria-label={t('导航菜单', 'Navigation menu')}
            aria-expanded={menu}
            aria-controls='site-nav'
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={19} /> : <Menu size={19} />}
          </button>
          <nav
            ref={navigation}
            id='site-nav'
            className='contents'
            aria-label={t('主导航', 'Main navigation')}
          >
            <div className='mast__links col-start-2 row-start-1 flex flex-wrap justify-end gap-x-4.5 gap-y-1 pr-4 pl-5.5 text-muted'>
              <a href={base + '/archive'} aria-current={current('/archive')}>
                {t('归档', 'Archive')}
              </a>
              {!!site.has_tags && (
                <a href={base + '/tags'} aria-current={current('/tags')}>
                  {t('标签', 'Tags')}
                </a>
              )}
              {links.map((d, i) => (
                <a
                  key={i}
                  href={d.path}
                  aria-current={d.path === base + path ? 'page' : undefined}
                >
                  {d.title}
                </a>
              ))}
            </div>
            <div className='mast__options col-start-4 row-start-1 flex items-center gap-1 text-muted'>
              {switchTo && (
                <a
                  href={switchTo}
                  className='button button--icon'
                  aria-label={t('English', '简体中文')}
                  title={t('English', '简体中文')}
                >
                  <Languages size={17} />
                </a>
              )}
              <Theme lang={lang} />
            </div>
          </nav>
        </div>
      </header>
      <main
        className='paper relative mx-auto mt-[clamp(32px,5vw,68px)] max-w-[754px] px-6 wrap-anywhere max-[761px]:px-5'
        data-width={article ? reading.width : undefined}
      >
        {article ? (
          <>
            <h1>{article.title}</h1>
            <div className='byline mt-4 mb-8 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line pb-6 wrap-anywhere text-[13px] text-muted'>
              <span className='font-[550] text-fg'>{site.author}</span>
              <time
                className='tabular-nums'
                dateTime={new Date(article.published_at).toISOString()}
              >
                {date(article.published_at)}
              </time>
              {Array.from(new Set(splitTags(article.tags))).map(s => (
                <a
                  className='text-accent hover:underline hover:underline-offset-[3px]'
                  key={s}
                  href={base + '/tags/' + groupKey(s)}
                >
                  #{s}
                </a>
              ))}
            </div>
            <ArticleTools lang={lang} key={'tools-' + article.id} />
            <article
              className='prose'
              data-font={reading.font}
              data-spacing={reading.spacing}
              style={{
                fontSize: 'calc(var(--reading-size) + ' + reading.size + 'px)',
              }}
              onClick={e => {
                if (
                  e.target instanceof HTMLImageElement &&
                  e.target.matches('[role="button"]')
                ) {
                  e.target.focus({ preventScroll: true })
                  show(e.target)
                  viewer.current?.showModal()
                }
              }}
              onKeyDown={e => {
                if (
                  e.target instanceof HTMLImageElement &&
                  (e.key === 'Enter' || e.key === ' ')
                ) {
                  e.preventDefault()
                  e.target.click()
                }
              }}
              dangerouslySetInnerHTML={markup}
            />
            <ResumeReading key={article.id} id={article.id} lang={lang} />
          </>
        ) : archive ? (
          <>
            <h1>{t('归档', 'Archive')}</h1>
            <Archive
              archive={archive}
              lang={lang}
              timezone={site.timezone}
              date={date}
            />
          </>
        ) : (
          <>
            <h1 className={home && list.length ? 'sr-only' : undefined}>
              {group?.title ?? site.name}
            </h1>
            {home && !before && (site.bio || site.avatar_id) && (
              <section className='byline flex items-center gap-4 border-b border-line pb-6.5 text-[15px] wrap-anywhere text-muted'>
                {site.avatar_id && (
                  <img
                    className='flex-none rounded-full object-cover'
                    src={siteIcon(site.avatar_id)}
                    width={56}
                    height={56}
                    alt=''
                  />
                )}
                <div>
                  <strong className='font-serif text-[20px] leading-[1.4] font-semibold text-fg'>
                    {site.author}
                  </strong>
                  {site.bio && (
                    <p className='mt-1 leading-[1.65] whitespace-pre-line'>
                      {site.bio}
                    </p>
                  )}
                </div>
              </section>
            )}
            {group?.entries?.map(item => (
              <a
                key={item.name}
                className='post post--index'
                href={base + path + '/' + groupKey(item.name)}
              >
                <h3>{item.name}</h3>
                <small>{item.total}</small>
              </a>
            ))}
            {!list.length && !group?.entries?.length && (
              <p className='py-17 text-center text-muted'>
                {t('尚未发布内容', 'Nothing published yet')}
              </p>
            )}
            {list.map((item, i) => {
              const dateLabel = (
                <time dateTime={new Date(item.published_at).toISOString()}>
                  {date(item.published_at)}
                </time>
              )
              if (!year)
                return (
                  <a
                    key={item.path}
                    href={item.path}
                    className='post post--index'
                  >
                    <h3>{item.title}</h3>
                    {dateLabel}
                  </a>
                )
              const stamp = year(item.published_at)
              const firstOfYear = !i || stamp !== year(list[i - 1].published_at)
              const tags = splitTags(item.tags ?? '').slice(0, 2)
              return (
                <a
                  key={item.path}
                  id={firstOfYear ? 'year-' + stamp : undefined}
                  aria-labelledby={'title-' + item.id}
                  href={item.path}
                  className='post post--story grid scroll-mt-6 items-baseline gap-x-6 gap-y-1.5 py-[clamp(22px,3vw,32px)] min-[720px]:grid-cols-[124px_minmax(0,1fr)]'
                >
                  {dateLabel}
                  <div>
                    <h2 id={'title-' + item.id}>{item.title}</h2>
                    {item.description?.trim() && (
                      <p className='mt-[9px] line-clamp-3 text-pretty'>
                        {item.description}
                      </p>
                    )}
                    {tags.length > 0 && (
                      <div className='mt-3 flex flex-wrap gap-x-3 gap-y-[3px] text-[13px] text-muted'>
                        {tags.map((tag, index) => (
                          <span key={index}>#{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </a>
              )
            })}
            {(next || before) && (
              <nav
                className='paper__pages mt-6.5 flex items-center gap-2.5 text-[13px] text-muted'
                aria-label={t('分页', 'Pagination')}
              >
                {before && (
                  <a
                    className='inline-flex min-h-10 items-center gap-1.5'
                    rel='prev'
                    href={prev ? '?before=' + prev : base + path}
                  >
                    <ArrowLeft size={14} />
                    {t('上一页', 'Previous page')}
                  </a>
                )}
                {next && (
                  <a
                    className='ml-auto inline-flex min-h-10 items-center gap-1.5'
                    rel='next'
                    href={'?before=' + next}
                  >
                    {t('下一页', 'Next page')}
                    <ArrowRight size={14} />
                  </a>
                )}
              </nav>
            )}
          </>
        )}
        <footer className='mt-[86px] flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-6 pb-13 wrap-anywhere'>
          <div className='flex flex-wrap items-center gap-2.5'>
            <span>
              {site.footer || '© ' + site.author}
              {site.show_attribution === 1 && (
                <span className='whitespace-nowrap'>
                  {t(' · 使用 ', ' · Built with ')}
                  <a
                    className='underline underline-offset-[3px]'
                    href='https://github.com/Sanjeever/inkheron'
                  >
                    InkHeron
                  </a>
                  {t(' 构建', '')}
                </span>
              )}
            </span>
            {site.navigation.map((item, i) =>
              'url' in item && item.location === 'footer' ? (
                <a href={item.url} key={i}>
                  {item.label}
                </a>
              ) : null
            )}
          </div>
          <div className='flex items-center gap-2.5'>
            <a
              className='button button--icon'
              href='/admin'
              aria-label={adminLabel}
              title={adminLabel}
            >
              <LayoutDashboard size={15} />
            </a>
            <a
              className='button button--icon'
              aria-label='RSS'
              title='RSS'
              href={base + '/feed.xml'}
            >
              <Rss size={15} />
            </a>
          </div>
        </footer>
      </main>
      <SearchDialog lang={lang} dialog={dialog} />
      <dialog
        ref={viewer}
        className='zoom size-full max-h-none max-w-none rounded-none border-0 bg-transparent backdrop:bg-[#080a0eeb]'
        aria-label={t('图片预览', 'Image preview')}
        onClose={() => show(undefined)}
      >
        <button
          className='size-full cursor-zoom-out outline-none'
          onClick={() => viewer.current?.close()}
          aria-label={t('关闭', 'Close')}
        >
          {zoom && (
            <img
              className={'max-h-[94dvh] max-w-[94vw] ' + zoom.className}
              src={zoom.src}
              alt={zoom.alt}
            />
          )}
          <X
            className='absolute top-4 right-4 size-9 rounded-full bg-black/60 p-2 text-white'
            size={20}
          />
        </button>
      </dialog>
      {top && (
        <button
          className='button button--icon reader__top fixed right-5 bottom-5.5 border border-line bg-overlay shadow-overlay hover:bg-surface hover:text-fg'
          aria-label={t('返回顶部', 'Back to top')}
          onClick={() => scrollTo(0, 0)}
        >
          <ArrowUp size={17} />
        </button>
      )}
    </div>
  )
}
