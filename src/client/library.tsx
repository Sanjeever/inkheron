import { useEffect, useState } from 'react'
import { api, explain } from './api'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
type ImageFile = { id: string; name: string; size: number }
type Ref = {
  title: string
  version: number
  state: 'draft' | 'current' | 'history' | 'extension'
}
export function Pager({
  lang,
  offset,
  set,
  more,
}: {
  lang: Locale
  offset: number
  set: (n: number) => void
  more: boolean
}) {
  const t = words(lang)
  return (
    (offset > 0 || more) && (
      <div className='row between'>
        <button disabled={!offset} onClick={() => set(offset - 20)}>
          {t('上一页', 'Previous')}
        </button>
        <small>{offset / 20 + 1}</small>
        <button disabled={!more} onClick={() => set(offset + 20)}>
          {t('下一页', 'Next')}
        </button>
      </div>
    )
  )
}
export default function Library({
  lang,
  choose,
}: {
  lang: Locale
  choose?: (image: ImageFile) => void
}) {
  const t = words(lang)
  const [images, list] = useState<ImageFile[]>([])
  const [selected, select] = useState<ImageFile>()
  const [refs, show] = useState<Ref[]>([])
  const [offset, page] = useState(0)
  const [start, move] = useState(0)
  const [query, search] = useState('')
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    fail('')
    const timer = setTimeout(() => {
      api<ImageFile[]>(
        'media?library&offset=' + offset + '&q=' + encodeURIComponent(query)
      )
        .then(rows => {
          if (active) list(rows)
        })
        .catch(e => {
          if (active) fail(explain(lang, e))
        })
    }, 180)
    return () => {
      clearTimeout(timer)
      active = false
    }
  }, [query, offset, version, lang])
  useEffect(() => {
    if (!selected) return
    let active = true
    show([])
    api<Ref[]>('media/' + selected.id + '?library&offset=' + start)
      .then(rows => {
        if (active) show(rows)
      })
      .catch(e => {
        if (active) fail(explain(lang, e))
      })
    return () => {
      active = false
    }
  }, [selected, start, lang])
  async function run(action: () => Promise<void>) {
    set(true)
    fail('')
    try {
      await action()
      refresh(v => v + 1)
      page(0)
      search('')
      select(undefined)
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  return (
    <section className='stack'>
      <input
        type='search'
        className='filter'
        aria-label={t('文件名', 'File name')}
        placeholder={t('搜索图片', 'Search images')}
        value={query}
        onChange={e => {
          page(0)
          search(e.target.value)
        }}
      />
      <label>
        {t('上传图片', 'Upload images')}
        <input
          disabled={busy}
          type='file'
          multiple
          accept='image/png,image/jpeg,image/webp,image/gif,image/avif'
          onChange={e => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void run(async () => {
              for (const f of files)
                await api('media?name=' + encodeURIComponent(f.name), 'POST', f)
            })
          }}
        />
      </label>
      {error && <p role='alert'>{error}</p>}
      {selected && (
        <section className='stack'>
          <a href={'/media/' + selected.id} target='_blank' rel='noreferrer'>
            <img
              className='fullImage'
              src={'/media/' + selected.id}
              alt={selected.name}
            />
          </a>
          <strong>
            {selected.name} · {Math.ceil(selected.size / 1024)} KB
          </strong>
          <div className='row wrap'>
            {choose ? (
              <button className='primary' onClick={() => choose(selected)}>
                {t('使用图片', 'Use image')}
              </button>
            ) : (
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      '![](/media/' + selected.id + ')'
                    )
                  } catch (e) {
                    fail(explain(lang, e))
                  }
                }}
              >
                {t('复制 Markdown', 'Copy Markdown')}
              </button>
            )}
            <button
              disabled={busy || !!refs.length}
              onClick={() => {
                if (confirm(t('永久删除图片？', 'Permanently delete image?')))
                  void run(() => api('media/' + selected.id, 'DELETE'))
              }}
            >
              {t('删除', 'Delete')}
            </button>
            <button onClick={() => select(undefined)}>
              {t('收起', 'Collapse')}
            </button>
          </div>
          {refs.slice(0, 20).map((r, i) => (
            <small key={i}>
              {
                {
                  draft: t('草稿', 'Draft'),
                  current: t('发布版本', 'Current'),
                  history: t('历史', 'History'),
                  extension: t('扩展', 'Extension'),
                }[r.state]
              }{' '}
              · {r.title} {r.version ? 'v' + r.version : ''}
            </small>
          ))}
          <Pager
            lang={lang}
            offset={start}
            set={move}
            more={refs.length > 20}
          />
        </section>
      )}
      <div className='gallery'>
        {images.slice(0, 20).map(item => (
          <button
            key={item.id}
            aria-pressed={item.id === selected?.id}
            onClick={() => {
              move(0)
              select(item)
            }}
          >
            <img loading='lazy' src={'/media/' + item.id} alt='' />
            {item.name}
          </button>
        ))}
      </div>
      <Pager lang={lang} offset={offset} set={page} more={images.length > 20} />
    </section>
  )
}
