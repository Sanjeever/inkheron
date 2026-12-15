import { useEffect, useMemo, useRef, useState } from 'react'
import Comments from './client/comments'
import type { CommentRow } from './shared/comments'
import { ArticleTools } from './article-tools'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CornerDownLeft,
  Languages,
  LoaderCircle,
  Menu,
  Rss,
  Search,
  X,
} from 'lucide-react'
import type { PublicItem, ReaderSite, Locale } from './shared/content'
import { prefix, splitTags, groupKey, labels, sections } from './shared/paths'
import type { Showcase } from './shared/showcase'
import { Theme, words, Logo, useNavigationMenu } from './shared/ui'
import { defaultReading, ReadingSettings, ResumeReading } from './reading'
import 'katex/dist/katex.min.css'
import { deriveReaderKey } from './shared/reader-key'
export type SiteData = {
  locked?: string
  next?: string
  before?: string
  previous?: string
  site: ReaderSite
  lang: Locale
  path: string
  showcase?: Showcase[]
  items: PublicItem[]
  group?: {
    title: string
    entries?: { name: string; total: number }[]
    posts?: PublicItem[]
  }
  adjacent?: ({ title: string; path: string } | undefined | null)[]
  article:
    | (PublicItem & {
        html: string
        series_name?: string | null
        comments?: CommentRow[]
        turnstile?: string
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
      <main className='center'>
        <div className='stack welcome'>
          <Logo />
          <h1>{t('从第一篇文章开始', 'Start your publication')}</h1>
          <a href='/admin' className='primary'>
            {t('创建博客', 'Set up InkHeron')} <ArrowRight size={16} />
          </a>
        </div>
      </main>
    )
  if (data.locked)
    return (
      <PasswordGate salt={data.locked} lang={data.lang} name={data.site.name} />
    )
  return <Paper {...data} />
}
function PasswordGate({
  salt,
  lang,
  name,
}: {
  salt: string
  lang: Locale
  name: string
}) {
  const t = words(lang)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <main className='login' lang={lang}>
      <form
        className='stack'
        onSubmit={async e => {
          e.preventDefault()
          const password = String(new FormData(e.currentTarget).get('password'))
          setBusy(true)
          setError('')
          try {
            const { api } = await import('./client/api')
            const key = await deriveReaderKey(password, salt)
            await api('unlock', 'POST', key)
            location.reload()
          } catch (error) {
            const { explain } = await import('./client/api')
            setError(explain(lang, error))
            setBusy(false)
          }
        }}
      >
        <a className='logo' href='/'>
          <img src='/heron.svg' alt='' width='28' height='28' />
          {name}
        </a>
        <h1>{t('密码保护', 'Password protected')}</h1>
        <label>
          {t('阅读密码', 'Reading password')}
          <input
            type='password'
            required
            name='password'
            autoComplete='current-password'
          />
        </label>
        {error && <p role='alert'>{error}</p>}
        <button className='primary' disabled={busy}>
          {t('阅读文章', 'Read article')}
        </button>
      </form>
    </main>
  )
}
type Result = { id: string; path: string; title: string; excerpt: string }
function Highlight({ text, query }: { text: string; query: string }) {
  const word = query.trim().toLowerCase()
  const index = text.toLowerCase().indexOf(word)
  if (index < 0 || !word) return text
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + word.length)}</mark>
      {text.slice(index + word.length)}
    </>
  )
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
  group,
  adjacent,
  showcase,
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
  const [response, setResponse] = useState<{
    term: string
    items: Result[] | null
  }>()
  const [query, search] = useState('')
  const term = query.trim()
  const pending = !!term && term !== response?.term
  const SearchIcon = pending ? LoaderCircle : Search
  const markup = useMemo(
    () => ({ __html: article?.html ?? '' }),
    [article?.html]
  )
  const viewer = useRef<HTMLDialogElement>(null)
  const [zoom, show] = useState<HTMLImageElement>()
  const [top, back] = useState(false)
  const [reading, setReading] = useState(defaultReading)
  const notes = path === '/notes'
  const archive = path === '/archive'
  const home = path === '/'
  const page = before?.startsWith('p') ? Number(before.slice(1)) : 0
  const prev = page > 1 ? 'p' + (page - 1) : previous
  const current = (href: string) =>
    path === href
      ? 'page'
      : (href === '/tags' || href === '/series' || href === '/notes') &&
          path.startsWith(href + '/')
        ? 'location'
        : undefined
  const list =
    group?.posts ?? items.filter(x => x.kind === (notes ? 'note' : 'post'))
  const layout = archive ? 'index' : site.layout
  const featured = home && !before ? list[0] : undefined
  const date = (v: number, withYear = true) =>
    new Intl.DateTimeFormat(lang, {
      timeZone: site.timezone,
      year: withYear ? 'numeric' : undefined,
      month: 'short',
      day: 'numeric',
    }).format(v)
  const year = (v: number) =>
    new Intl.DateTimeFormat('en', {
      timeZone: site.timezone,
      year: 'numeric',
    }).format(v)
  function open() {
    setMenu(false)
    if (dialog.current?.open) dialog.current.querySelector('input')?.select()
    else dialog.current?.showModal()
  }
  useEffect(() => {
    if (!term) {
      setResponse(undefined)
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(
        '/api/v1/search?' + new URLSearchParams({ locale: lang, q: term }),
        { signal: controller.signal }
      )
        .then(async r => {
          if (!r.ok) throw new Error()
          const items = (await r.json()) as Result[]
          if (!controller.signal.aborted) setResponse({ term, items })
        })
        .catch(() => {
          if (!controller.signal.aborted) setResponse({ term, items: null })
        })
    }, 220)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, lang])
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
      <header className='mast'>
        <a className='logo' href={base + '/'} aria-current={current('/')}>
          <img src='/heron.svg' width='26' height='26' alt='' />
          <span>{site.name}</span>
        </a>
        <div className='readerTools row'>
          <button
            className='icon'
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
          className='siteMenu'
          onKeyDown={event => {
            if (event.key === 'Escape') closeMenu()
          }}
        >
          <button
            ref={menuButton}
            className='icon menuToggle'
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
            aria-label={t('主导航', 'Main navigation')}
          >
            <div className='menuLinks'>
              <a href={base + '/archive'} aria-current={current('/archive')}>
                {t('归档', 'Archive')}
              </a>
              {!!site.has_notes && (
                <a href={base + '/notes'} aria-current={current('/notes')}>
                  {t('动态', 'Notes')}
                </a>
              )}
              {!!site.has_tags && (
                <a href={base + '/tags'} aria-current={current('/tags')}>
                  {t('标签', 'Tags')}
                </a>
              )}
              {!!site.has_series && (
                <a href={base + '/series'} aria-current={current('/series')}>
                  {t('合集', 'Series')}
                </a>
              )}
              {!!site.visible_extensions &&
                Object.entries(sections).map(
                  ([key, bit]) =>
                    (site.visible_extensions & bit) !== 0 && (
                      <a
                        key={key}
                        href={base + '/~' + key}
                        aria-current={current('/~' + key)}
                      >
                        {labels(lang)[key as keyof typeof sections]}
                      </a>
                    )
                )}
              {items
                .filter(d => d.kind === 'page' && d.locale === lang)
                .slice(0, 24)
                .map(d => (
                  <a
                    key={d.id}
                    href={d.path}
                    aria-current={d.path === base + path ? 'page' : undefined}
                  >
                    {d.title}
                  </a>
                ))}
            </div>
            <div className='siteOptions row'>
              {switchTo && (
                <a
                  href={switchTo}
                  className='icon'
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
      <main className='paper' data-width={article ? reading.width : undefined}>
        {article ? (
          <>
            <h1>{article.title}</h1>
            <div className='byline'>
              <span>
                {site.author} · {date(article.published_at)}
              </span>
              {Array.from(new Set(splitTags(article.tags))).map(s => (
                <a key={s} href={base + '/tags/' + groupKey(s)}>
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
            {article.series_name && (
              <nav className='row between seriesNav'>
                <a href={base + '/series/' + groupKey(article.series_name)}>
                  {article.series_name}
                </a>
                {adjacent?.map(
                  (item, i) =>
                    item && (
                      <a key={item.path} href={item.path}>
                        {i ? t('下一篇', 'Next') : t('上一篇', 'Previous')} ·{' '}
                        {item.title}
                      </a>
                    )
                )}
              </nav>
            )}
            {article.comments && (
              <Comments
                key={article.id}
                timezone={site.timezone}
                id={article.id}
                lang={lang}
                siteKey={article.turnstile}
                initial={article.comments}
              />
            )}
          </>
        ) : (
          <>
            <h1 className={home && list.length ? 'sr-only' : undefined}>
              {group
                ? group.title
                : notes
                  ? t('动态', 'Notes')
                  : archive
                    ? t('归档', 'Archive')
                    : site.name}
            </h1>
            {group?.entries?.map(item => (
              <a
                key={item.name}
                className='post index'
                href={base + path + '/' + groupKey(item.name)}
              >
                <h3>{item.name}</h3>
                <small>{item.total}</small>
              </a>
            ))}
            {!!showcase?.length && (
              <section
                className={path === '/~albums' ? 'showcase albums' : 'showcase'}
              >
                {showcase.map(item => (
                  <section className='stack' key={item.id}>
                    {item.image_id && (
                      <img
                        loading='lazy'
                        src={'/media/' + item.image_id}
                        alt=''
                      />
                    )}
                    <h2>{item.title}</h2>
                    {item.description && (
                      <p className='whitespace-pre-wrap'>{item.description}</p>
                    )}
                    {!!item.links.length && (
                      <div className='row wrap'>
                        {item.links.map((link, i) => (
                          <a key={i} href={link.url} rel='noreferrer'>
                            {link.name} <ArrowUpRight size={14} aria-hidden />
                          </a>
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </section>
            )}
            {!showcase?.length && !list.length && !group?.entries?.length && (
              <p className='empty'>
                {t('尚未发布内容', 'Nothing published yet')}
              </p>
            )}
            {list.map((item, i) => {
              const lead = item === featured
              const previousItem = list[i - 1]
              const showYear =
                !group &&
                !lead &&
                (!previousItem ||
                  previousItem === featured ||
                  year(previousItem.published_at) !== year(item.published_at))
              const cover = layout === 'journal' || (lead && layout === 'index')
              const title = item.title || item.description
              return (
                <div key={item.id}>
                  {showYear && (
                    <h2 className='year'>{year(item.published_at)}</h2>
                  )}
                  <a
                    href={item.path}
                    className={'post ' + layout + (lead ? ' lead' : '')}
                  >
                    {cover && item.cover && (
                      <img
                        loading={lead ? 'eager' : 'lazy'}
                        src={'/media/' + item.cover}
                        alt=''
                      />
                    )}
                    <div>
                      <h3>{title || date(item.published_at)}</h3>
                      {(lead || layout !== 'index') &&
                        item.description &&
                        item.description !== title && <p>{item.description}</p>}
                    </div>
                    {title && (
                      <time
                        dateTime={new Date(item.published_at).toISOString()}
                      >
                        {date(
                          item.published_at,
                          lead || !!group || layout === 'journal'
                        )}
                      </time>
                    )}
                  </a>
                </div>
              )
            })}
            {(next || before) && (
              <nav
                className='readerPages row'
                aria-label={t('分页', 'Pagination')}
              >
                {before && (
                  <a rel='prev' href={prev ? '?before=' + prev : base + path}>
                    <ArrowLeft size={14} />
                    {t('上一页', 'Previous page')}
                  </a>
                )}
                {next && (
                  <a rel='next' href={'?before=' + next}>
                    {t('下一页', 'Next page')}
                    <ArrowRight size={14} />
                  </a>
                )}
              </nav>
            )}
          </>
        )}
        <footer className='row between'>
          <span>© {site.author}</span>
          <a aria-label='RSS' href={base + '/feed.xml'}>
            <Rss size={15} />
          </a>
        </footer>
      </main>
      <dialog
        ref={dialog}
        className='searchBox'
        aria-label={t('搜索', 'Search')}
        onClose={() => search('')}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            event.currentTarget.close()
            return
          }
          if (pending || !term) return
          if (
            event.key === 'Enter' &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault()
            event.currentTarget.querySelector('a')?.click()
            return
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>('input, a')
          )
          const index = items.indexOf(event.target as HTMLElement)
          if (index < 0 || items.length < 2) return
          event.preventDefault()
          items[
            (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
              items.length
          ].focus()
        }}
      >
        <div className='row'>
          <SearchIcon
            size={18}
            aria-hidden
            className={pending ? 'loading' : undefined}
          />
          <input
            type='search'
            maxLength={96}
            aria-label={t('搜索', 'Search')}
            placeholder={t('搜索本站', 'Search')}
            value={query}
            onChange={e => search(e.target.value)}
          />
          <button
            className='searchClose'
            onClick={() => dialog.current?.close()}
          >
            {t('关闭', 'Close')}
          </button>
        </div>
        <div className='searchResults' aria-busy={pending} inert={pending}>
          {response?.items === null && (
            <p role='alert'>
              {t('无法加载搜索索引', 'Could not load the search index')}
            </p>
          )}
          {response?.items?.length === 0 && (
            <p role='status'>{t('没有匹配的内容', 'No matches')}</p>
          )}
          {response?.items?.map(x => (
            <a key={x.id} href={x.path}>
              <span>
                <Highlight text={x.title || x.path} query={response.term} />
                {x.excerpt && (
                  <small>
                    <Highlight text={x.excerpt} query={response.term} />
                  </small>
                )}
              </span>
              <CornerDownLeft size={15} aria-hidden />
            </a>
          ))}
        </div>
      </dialog>
      <dialog
        ref={viewer}
        className='zoom'
        aria-label={t('图片预览', 'Image preview')}
        onClose={() => show(undefined)}
      >
        <button
          onClick={() => viewer.current?.close()}
          aria-label={t('关闭', 'Close')}
        >
          {zoom && (
            <img className={zoom.className} src={zoom.src} alt={zoom.alt} />
          )}
          <X size={20} />
        </button>
      </dialog>
      {top && (
        <button
          className='icon toTop'
          aria-label={t('返回顶部', 'Back to top')}
          onClick={() => scrollTo(0, 0)}
        >
          <ArrowUp size={17} />
        </button>
      )}
    </div>
  )
}
