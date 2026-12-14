import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, Languages, Rss, Search, X } from 'lucide-react'
import type { PublicItem, SiteInfo, Locale } from './shared/content'
import { prefix, splitTags } from './shared/paths'
import { Theme, words, Logo } from './shared/ui'
import 'katex/dist/katex.min.css'
type SiteData = {
  site: SiteInfo
  lang: Locale
  path: string
  items: PublicItem[]
  article: (PublicItem & { html: string }) | null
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
  return <Paper {...data} />
}
function Paper({ site, lang, path, items, article }: SiteData) {
  const t = words(lang)
  const base = prefix(lang, site.locale)
  const switchTo =
    items.find(
      item => item.content_id === article?.content_id && item.locale !== lang
    )?.path ?? prefix(lang === 'en' ? 'zh-CN' : 'en', site.locale) + '/'
  const dialog = useRef<HTMLDialogElement>(null)
  const [results, setResults] = useState<PublicItem[]>(items)
  const [query, search] = useState('')
  const [failed, fail] = useState(false)
  const [sections, outline] = useState<{ id: string; title: string }[]>([])
  const [zoom, show] = useState('')
  const [top, back] = useState(false)
  const [limit, more] = useState(15)
  const notes = path === '/notes'
  const archive = path === '/archive'
  const list = items.filter(x => x.kind === (notes ? 'note' : 'post'))
  const date = (v: number) =>
    new Intl.DateTimeFormat(lang, {
      timeZone: site.timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(v)
  const year = (v: number) =>
    new Intl.DateTimeFormat('en', {
      timeZone: site.timezone,
      year: 'numeric',
    }).format(v)
  function open() {
    dialog.current?.showModal()
    if (!results.length || !('body' in results[0])) {
      fetch('/api/v1/search?locale=' + lang)
        .then(async r => {
          if (!r.ok) throw new Error()
          setResults((await r.json()) as PublicItem[])
          fail(false)
        })
        .catch(() => fail(true))
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        open()
      }
      if (event.key === 'Escape') show('')
    }
    const scroll = () => back(window.scrollY > 600)
    document.addEventListener('keydown', listener)
    window.addEventListener('scroll', scroll)
    if (article)
      outline(
        Array.from(document.querySelectorAll('article h2,article h3'), h => ({
          id: h.id,
          title: h.textContent ?? '',
        }))
      )
    return () => {
      document.removeEventListener('keydown', listener)
      window.removeEventListener('scroll', scroll)
    }
  }, [lang, article])
  return (
    <div className='reader' lang={lang}>
      <header className='mast row between'>
        <a className='logo' href={base + '/'}>
          <img src='/heron.svg' width='26' height='26' alt='' />
          {site.name}
        </a>
        <nav className='row'>
          <a href={base + '/archive'}>{t('归档', 'Archive')}</a>
          <a href={base + '/notes'}>{t('动态', 'Notes')}</a>
          {items
            .filter(d => d.kind === 'page' && d.locale === lang)
            .map(d => (
              <a key={d.id} href={d.path}>
                {d.title}
              </a>
            ))}
          <button
            className='icon'
            aria-label={t('搜索', 'Search')}
            onClick={open}
          >
            <Search size={16} />
          </button>
          <a
            href={switchTo}
            className='icon'
            aria-label={t('English', '简体中文')}
          >
            <Languages size={17} />
          </a>
          <Theme lang={lang} />
        </nav>
      </header>
      <main className='paper'>
        {article ? (
          <>
            <h1>{article.title}</h1>
            <div className='byline'>
              {site.author} · {date(article.published_at)}{' '}
              {splitTags(article.tags).map(s => (
                <span key={s}> #{s}</span>
              ))}
            </div>
            {sections.length > 1 && (
              <aside className='outline'>
                {sections.map(s => (
                  <a href={'#' + s.id} key={s.id}>
                    {s.title}
                  </a>
                ))}
              </aside>
            )}
            <article
              className='prose'
              onClick={e => {
                if (e.target instanceof HTMLImageElement) show(e.target.src)
              }}
              dangerouslySetInnerHTML={{ __html: article.html }}
            />
          </>
        ) : (
          <>
            <h1>
              {notes
                ? t('动态', 'Notes')
                : archive
                  ? t('归档', 'Archive')
                  : site.name}
            </h1>
            {!list.length && (
              <p className='empty'>
                {t('尚未发布内容', 'Nothing published yet')}
              </p>
            )}
            {list.slice(0, archive ? list.length : limit).map((item, i) => (
              <div key={item.id}>
                {(!i ||
                  year(list[i - 1].published_at) !==
                    year(item.published_at)) && (
                  <h2 className='year'>{year(item.published_at)}</h2>
                )}
                <a
                  href={item.path}
                  className={'post ' + (archive ? 'index' : site.layout)}
                >
                  <div>
                    {!archive && site.layout === 'journal' && item.cover && (
                      <img loading='lazy' src={'/media/' + item.cover} alt='' />
                    )}
                    <h3>
                      {item.title ||
                        item.description ||
                        date(item.published_at)}
                    </h3>
                    {!archive &&
                      site.layout !== 'index' &&
                      item.description && <p>{item.description}</p>}
                  </div>
                  <time>{date(item.published_at)}</time>
                </a>
              </div>
            ))}
            {!archive && limit < list.length && (
              <button className='secondary' onClick={() => more(limit + 15)}>
                {t('更多', 'More')}
              </button>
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
      <dialog ref={dialog} className='searchBox'>
        <div className='row'>
          <input
            type='search'
            aria-label={t('搜索', 'Search')}
            placeholder={t('搜索本站', 'Search')}
            value={query}
            onChange={e => search(e.target.value)}
          />
          <button
            className='icon'
            aria-label={t('关闭', 'Close')}
            onClick={() => dialog.current?.close()}
          >
            <X size={17} />
          </button>
        </div>
        {failed && (
          <p role='alert'>
            {t('无法加载搜索索引', 'Could not load the search index')}
          </p>
        )}
        {results
          .filter(x =>
            [x.title, x.tags, x.description, 'body' in x ? x.body : '']
              .join(' ')
              .toLowerCase()
              .includes(query.trim().toLowerCase())
          )
          .slice(0, 30)
          .map(x => (
            <a key={x.id} href={x.path}>
              {x.title || x.path}
            </a>
          ))}
      </dialog>
      {zoom && (
        <button
          className='zoom'
          onClick={() => show('')}
          aria-label={t('关闭', 'Close')}
        >
          <img src={zoom} alt='' />
        </button>
      )}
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
