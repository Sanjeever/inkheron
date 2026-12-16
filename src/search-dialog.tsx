import { useEffect, useState, type RefObject } from 'react'
import { CornerDownLeft, LoaderCircle, Search } from 'lucide-react'
import type { Locale } from './shared/content'
import { words } from './shared/ui'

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

export function SearchDialog({
  lang,
  dialog,
}: {
  lang: Locale
  dialog: RefObject<HTMLDialogElement | null>
}) {
  const t = words(lang)
  const [response, setResponse] = useState<{
    term: string
    items: Result[] | null
  }>()
  const [query, search] = useState('')
  const term = query.trim()
  const pending = !!term && term !== response?.term
  const SearchIcon = pending ? LoaderCircle : Search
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
  return (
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
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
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
        <button className='searchClose' onClick={() => dialog.current?.close()}>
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
  )
}
