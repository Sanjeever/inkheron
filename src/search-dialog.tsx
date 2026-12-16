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
      className='search-dialog mx-auto mt-[10dvh] mb-0 max-h-[78dvh] w-[min(570px,92vw)] flex-col open:flex'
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
      <div className='search-dialog__bar flex items-center gap-2.5 py-2 pr-3 pl-4.5 text-muted'>
        <SearchIcon
          size={18}
          aria-hidden
          className={pending ? 'shrink-0 motion-safe:animate-spin' : 'shrink-0'}
        />
        <input
          className='border-0 bg-transparent px-0 text-[16px] text-fg shadow-none'
          type='search'
          maxLength={96}
          aria-label={t('搜索', 'Search')}
          placeholder={t('搜索本站', 'Search')}
          value={query}
          onChange={e => search(e.target.value)}
        />
        <button
          className='rounded-control p-2 text-[13px] font-medium whitespace-nowrap hover:bg-hover'
          onClick={() => dialog.current?.close()}
        >
          {t('关闭', 'Close')}
        </button>
      </div>
      <div
        className='search-dialog__results overflow-auto overscroll-contain border-t border-line p-1.5 empty:hidden inert:opacity-55'
        aria-busy={pending}
        inert={pending}
      >
        {response?.items === null && (
          <p role='alert'>
            {t('无法加载搜索索引', 'Could not load the search index')}
          </p>
        )}
        {response?.items?.length === 0 && (
          <p role='status'>{t('没有匹配的内容', 'No matches')}</p>
        )}
        {response?.items?.map(x => (
          <a
            className='flex items-center justify-between gap-3.5 rounded-control p-3 font-[550] wrap-anywhere -outline-offset-2'
            key={x.id}
            href={x.path}
          >
            <span>
              <Highlight text={x.title || x.path} query={response.term} />
              {x.excerpt && (
                <small className='mt-1 block leading-normal font-normal text-muted'>
                  <Highlight text={x.excerpt} query={response.term} />
                </small>
              )}
            </span>
            <CornerDownLeft
              className='invisible shrink-0'
              size={15}
              aria-hidden
            />
          </a>
        ))}
      </div>
    </dialog>
  )
}
