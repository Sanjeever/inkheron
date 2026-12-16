import { useEffect, useRef, useState } from 'react'
import { FilePicker } from './file-picker'
import { Pager, usePager } from './pager'
import { api, explain } from './api'
import type { Locale } from '../shared/content'
import { imageLimit } from '../shared/images'
import { words } from '../shared/ui'
type ImageFile = { id: string; name: string; size: number }
type Ref = {
  title: string
  version: number | null
  state: 'draft' | 'current' | 'history' | 'logo' | 'avatar'
}
export default function Library({
  lang,
  choose,
  insertFiles,
}: {
  lang: Locale
  choose?: (image: ImageFile) => void
  insertFiles?: (files: File[]) => void
}) {
  const t = words(lang)
  const [images, list] = useState<ImageFile[]>([])
  const [selected, select] = useState<ImageFile>()
  const [refs, show] = useState<Ref[]>()
  const [copied, copy] = useState(false)
  const [loading, load] = useState(true)
  const detail = useRef<HTMLElement>(null)
  const returnTo = useRef<string | null>(null)
  const copyLabel = t('复制 Markdown', 'Copy Markdown')
  const { offset, page, size } = usePager(154, 360, 428, true)
  const { offset: start, page: move, size: refSize } = usePager(38, 538, 570)
  const [query, search] = useState('')
  const [error, fail] = useState('')
  const [busy, set] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    load(true)
    const timer = setTimeout(
      () => {
        api<ImageFile[]>(
          'media?library&offset=' + offset + '&q=' + encodeURIComponent(query)
        )
          .then(rows => {
            if (active) {
              if (!rows.length && offset) page(offset - size)
              else list(rows)
            }
          })
          .catch(e => {
            if (active) fail(explain(lang, e))
          })
          .finally(() => {
            if (active) load(false)
          })
      },
      query ? 180 : 0
    )
    return () => {
      clearTimeout(timer)
      active = false
    }
  }, [query, offset, version, lang])
  useEffect(() => {
    if (!selected) return
    let active = true
    show(undefined)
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
  useEffect(() => {
    copy(false)
    if (selected) {
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [selected])
  async function upload(files: File[]) {
    const failures: string[] = []
    fail('')
    select(undefined)
    for (const [i, f] of files.entries()) {
      set(t('上传中', 'Uploading') + ' ' + (i + 1) + ' / ' + files.length)
      try {
        if (f.size > imageLimit) throw new Error('large')
        await api('media?name=' + encodeURIComponent(f.name), 'POST', f)
      } catch (e) {
        failures.push(f.name + ' · ' + explain(lang, e))
      }
    }
    set('')
    fail(failures.join('\n'))
    if (failures.length < files.length) {
      page(0)
      search('')
      refresh(v => v + 1)
    }
  }
  async function remove(id: string) {
    set(t('删除中…', 'Deleting…'))
    fail('')
    try {
      await api('media/' + id, 'DELETE')
      refresh(v => v + 1)
      select(undefined)
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set('')
    }
  }
  return (
    <section className='library mt-6.5 flex flex-col gap-[17px]'>
      {!selected && (
        <>
          <FilePicker
            lang={lang}
            images
            busy={busy}
            onFiles={insertFiles ?? upload}
          />
          <input
            type='search'
            className='my-1 max-w-80'
            maxLength={255}
            disabled={!!busy}
            aria-label={t('文件名', 'File name')}
            placeholder={t('搜索图片', 'Search images')}
            value={query}
            onChange={e => {
              fail('')
              select(undefined)
              page(0)
              search(e.target.value)
            }}
          />
        </>
      )}
      {error && <p role='alert'>{error}</p>}
      {selected && (
        <section
          key={selected.id}
          ref={detail}
          tabIndex={-1}
          className='library__detail flex scroll-mt-19 flex-col gap-[17px] py-3'
        >
          <a href={'/media/' + selected.id} target='_blank' rel='noreferrer'>
            <img
              className='max-h-[min(32vh,260px)] max-w-full object-contain'
              src={'/media/' + selected.id}
              alt={selected.name}
            />
          </a>
          <strong>
            {selected.name} · {Math.ceil(selected.size / 1024)} KB
          </strong>
          <div className='library__actions flex flex-wrap items-center gap-2.5'>
            {choose ? (
              <button
                className='button button--primary'
                onClick={() => choose(selected)}
              >
                {t('使用图片', 'Use image')}
              </button>
            ) : (
              <button
                className='button button--secondary copy-button'
                data-label={copyLabel}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      '![](/media/' + selected.id + ')'
                    )
                    copy(true)
                  } catch (e) {
                    fail(explain(lang, e))
                  }
                }}
              >
                <span>{copied ? t('已复制', 'Copied') : copyLabel}</span>
              </button>
            )}
            <button
              className='button button--danger'
              disabled={!!busy || !refs || !!refs.length || start > 0}
              onClick={() => {
                if (confirm(t('永久删除图片？', 'Permanently delete image?')))
                  void remove(selected.id)
              }}
            >
              {t('删除', 'Delete')}
            </button>
            <button
              onClick={() => {
                returnTo.current = selected.id
                select(undefined)
              }}
            >
              {t('收起', 'Collapse')}
            </button>
          </div>
          {!refs && !error && (
            <small role='status'>
              {t('检查引用中…', 'Checking references…')}
            </small>
          )}
          {refs?.length === 0 && !start && (
            <small>{t('暂无引用', 'No references')}</small>
          )}
          {refs?.slice(0, refSize).map((r, i) => (
            <small key={i}>
              {
                {
                  logo: t('站点 Logo 与浏览器图标', 'Site logo and favicon'),
                  avatar: t('头像', 'Avatar'),
                  draft: t('草稿', 'Draft'),
                  current: t('发布版本', 'Current'),
                  history: t('历史', 'History'),
                }[r.state]
              }{' '}
              · {r.title} {r.version ? 'v' + r.version : ''}
            </small>
          ))}
          <Pager
            lang={lang}
            offset={start}
            set={move}
            size={refSize}
            more={(refs?.length ?? 0) > refSize}
          />
        </section>
      )}
      {!selected && (
        <>
          {!images.length && !error && (
            <p className='py-17 text-center text-muted' role='status'>
              {loading
                ? t('加载中…', 'Loading…')
                : query
                  ? t('没有匹配的图片', 'No matching images')
                  : t('暂无图片', 'No images yet')}
            </p>
          )}
          <div
            className='library__gallery grid grid-cols-2 gap-3.5 min-[600px]:grid-cols-3 min-[940px]:grid-cols-4 min-[1150px]:grid-cols-5'
            aria-busy={loading}
          >
            {images.slice(0, size).map(item => (
              <button
                key={item.id}
                className='grid content-start justify-stretch text-left wrap-anywhere'
                ref={button => {
                  if (button && returnTo.current === item.id) {
                    returnTo.current = null
                    button.focus()
                  }
                }}
                disabled={!!busy}
                onClick={() => {
                  fail('')
                  show(undefined)
                  move(0)
                  select(item)
                }}
              >
                <img
                  className='h-27 w-full rounded-[7px] bg-surface object-cover'
                  loading='lazy'
                  src={'/media/' + item.id}
                  alt=''
                />
                <span className='truncate' title={item.name}>
                  {item.name}
                </span>
              </button>
            ))}
          </div>
          <Pager
            lang={lang}
            offset={offset}
            set={n => {
              page(n)
              select(undefined)
            }}
            size={size}
            more={images.length > size}
          />
        </>
      )}
    </section>
  )
}
