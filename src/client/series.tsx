import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Plus, X } from 'lucide-react'
import type { Entry, Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'
import { Pager, usePager } from './pager'

export type Membership = Pick<Entry, 'series_name' | 'position'>
export type Series = { name: string; locale: Locale; total: number }

export function updateSeries(
  id: string,
  version: number,
  expected: string,
  name: string,
  position?: number
) {
  return api<Membership>('groups', 'PUT', {
    id,
    version,
    expected_name: expected,
    name,
    position,
  })
}

export function SeriesDialog({
  lang,
  title,
  busy,
  close,
  children,
}: {
  lang: Locale
  title: string
  busy: boolean
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className='seriesDialog'
      aria-label={title}
      onKeyDown={e => e.stopPropagation()}
      onCancel={e => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className='row between'>
        <h2>{title}</h2>
        <button
          type='button'
          className='icon'
          disabled={busy}
          onClick={close}
          aria-label={words(lang)('关闭', 'Close')}
        >
          <X size={16} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function GroupChoices<T>({
  lang,
  params,
  label,
  render,
  reset,
}: {
  lang: Locale
  params: Record<string, string>
  label: string
  render: (item: T) => ReactNode
  reset?: () => void
}) {
  const t = words(lang)
  const [q, search] = useState('')
  const { offset, page, size } = usePager(70, 370, 390)
  const [rows, setRows] = useState<T[]>()
  const [error, fail] = useState('')
  const path =
    'groups?' + new URLSearchParams({ ...params, q, offset: String(offset) })
  useEffect(() => {
    let current = true
    fail('')
    setRows(undefined)
    const timer = setTimeout(
      () => {
        api<T[]>(path)
          .then(result => {
            if (current) setRows(result)
          })
          .catch(e => {
            if (current) fail(explain(lang, e))
          })
      },
      q ? 160 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [path, q, lang])
  return (
    <div>
      <input
        type='search'
        maxLength={220}
        aria-label={label}
        placeholder={label}
        value={q}
        onChange={e => {
          search(e.target.value)
          page(0)
          reset?.()
        }}
      />
      {error ? (
        <p role='alert'>{error}</p>
      ) : !rows?.length ? (
        <p role='status' className='byline'>
          {rows ? t('没有匹配的内容', 'No matches') : t('加载中…', 'Loading…')}
        </p>
      ) : (
        rows.slice(0, size).map(render)
      )}
      <Pager
        lang={lang}
        offset={offset}
        set={next => {
          page(next)
          reset?.()
        }}
        size={size}
        more={(rows?.length ?? 0) > size}
      />
    </div>
  )
}

export function SeriesPicker({
  lang,
  locale,
  name,
  position,
  save,
  close,
}: {
  lang: Locale
  locale: Locale
  name: string
  position: number | null
  save: (name: string, position?: number) => Promise<void>
  close: () => void
}) {
  const t = words(lang)
  const [creating, create] = useState(false)
  const [selected, select] = useState(name)
  const [order, setOrder] = useState(String(position ?? ''))
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  function choose(next: string) {
    select(next)
    setOrder(next === name ? String(position ?? '') : '')
  }
  async function apply(next: string) {
    lock(true)
    try {
      await save(next, next && order ? Number(order) : undefined)
      close()
    } catch (e) {
      fail(explain(lang, e))
      lock(false)
    }
  }
  return (
    <SeriesDialog
      lang={lang}
      title={
        name ? t('编辑合集', 'Edit series') : t('加入合集', 'Add to series')
      }
      busy={busy}
      close={close}
    >
      <form
        className='stack'
        onSubmit={e => {
          e.preventDefault()
          if (selected.trim() && !busy) void apply(selected.trim())
        }}
      >
        <div className='row between'>
          <small>
            {name ? name + ' · ' : ''}
            {locale}
          </small>
          <button
            type='button'
            className='seriesAction'
            disabled={busy}
            onClick={() => {
              create(!creating)
              choose(creating ? name : '')
            }}
          >
            {!creating && <Plus size={15} />}
            {creating
              ? t('选择已有合集', 'Select existing series')
              : t('新建合集', 'New series')}
          </button>
        </div>
        {creating ? (
          <label>
            {t('合集名称', 'Series name')}
            <input
              required
              maxLength={100}
              value={selected}
              onChange={e => select(e.target.value)}
            />
          </label>
        ) : (
          <GroupChoices<Series>
            lang={lang}
            params={{ directory: 'series', locale }}
            label={t('搜索合集', 'Search series')}
            render={item => (
              <button
                className='seriesChoice row between'
                key={item.name}
                type='button'
                disabled={busy}
                aria-pressed={item.name === selected}
                onClick={() => choose(item.name)}
              >
                <span>{item.name}</span>
                {item.name === selected ? (
                  <Check size={16} />
                ) : (
                  <small>{item.total}</small>
                )}
              </button>
            )}
          />
        )}
        {selected.trim() && (
          <label className='seriesOrder'>
            <span>
              {t('顺序', 'Order')}
              {!creating && <small> · {selected}</small>}
            </span>
            <input
              type='number'
              min={0}
              max={999999}
              placeholder={t('末尾', 'Last')}
              value={order}
              onChange={e => setOrder(e.target.value)}
            />
          </label>
        )}
        {error && <p role='alert'>{error}</p>}
        <div className='row between'>
          {name && (
            <button type='button' disabled={busy} onClick={() => apply('')}>
              {t('移出合集', 'Remove from series')}
            </button>
          )}
          <button
            className='primary'
            disabled={
              busy ||
              !selected.trim() ||
              (selected.trim() === name && order === String(position))
            }
          >
            {!name
              ? t('加入合集', 'Add to series')
              : selected.trim() === name
                ? t('保存顺序', 'Save order')
                : t('移入合集', 'Move to series')}
          </button>
        </div>
      </form>
    </SeriesDialog>
  )
}
