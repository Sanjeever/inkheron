import type { Locale, PublicItem } from './shared/content'
import { words } from './shared/ui'

type ArchivePost = Pick<PublicItem, 'path' | 'published_at' | 'title'>
export type ArchiveData = ArchivePost[] | { __html: string }

export function Archive({
  archive,
  lang,
  timezone,
  date,
}: {
  archive: ArchiveData
  lang: Locale
  timezone: string
  date: (time: number) => string
}) {
  if (!Array.isArray(archive))
    return <div id='archive' dangerouslySetInnerHTML={archive} />
  const t = words(lang)
  const year = new Intl.DateTimeFormat('en', {
    timeZone: timezone,
    year: 'numeric',
  }).format
  const years = new Map<string, ArchivePost[]>()
  for (const post of archive) {
    const key = year(post.published_at)
    const posts = years.get(key)
    if (posts) posts.push(post)
    else years.set(key, [post])
  }
  return (
    <div id='archive'>
      {years.size > 1 && (
        <nav
          className='archiveYears row'
          aria-label={t('按年份跳转', 'Jump to year')}
        >
          {Array.from(years, ([key, posts]) => (
            <a href={'#year-' + key} key={key}>
              {key} <small>({posts.length})</small>
            </a>
          ))}
        </nav>
      )}
      {!archive.length && (
        <p className='py-17 text-center text-muted'>
          {t('尚未发布内容', 'Nothing published yet')}
        </p>
      )}
      {Array.from(years, ([key, posts]) => (
        <div key={key}>
          <h2 className='year' id={'year-' + key}>
            {key}
            <small>{posts.length}</small>
          </h2>
          {posts.map(post => (
            <a key={post.path} href={post.path} className='post index'>
              <h3>{post.title}</h3>
              <time dateTime={new Date(post.published_at).toISOString()}>
                {date(post.published_at)}
              </time>
            </a>
          ))}
        </div>
      ))}
    </div>
  )
}
