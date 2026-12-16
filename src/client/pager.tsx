import { useState, useSyncExternalStore } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'

function subscribe(resize: () => void) {
  window.addEventListener('resize', resize)
  return () => window.removeEventListener('resize', resize)
}

// 为工具栏和分页控件留出空间。服务端多取一条记录，用于判断是否还有下一页。
export function usePager(
  rowHeight: number | ((width: number) => number),
  reserved: number,
  mobileReserved: number,
  gallery = false
) {
  const [start, page] = useState(0)
  const size = useSyncExternalStore(
    subscribe,
    () => {
      const width = window.innerWidth
      const height =
        typeof rowHeight === 'number' ? rowHeight : rowHeight(width)
      const available =
        window.innerHeight - (width <= 760 ? mobileReserved : reserved)
      const columns = gallery
        ? width >= 1150
          ? 5
          : width >= 940
            ? 4
            : width >= 600
              ? 3
              : 2
        : 1
      return Math.min(20, Math.max(1, Math.floor(available / height)) * columns)
    },
    () => 20
  )
  const offset = Math.floor(start / size) * size
  return { offset, page, size }
}

export function Pager({
  lang,
  offset,
  set,
  more,
  size,
}: {
  lang: Locale
  offset: number
  set: (next: number) => void
  more: boolean
  size: number
}) {
  const t = words(lang)
  if (!offset && !more) return null
  return (
    <div className='flex items-center justify-between gap-2.5 pt-2 text-[13px] [&>button]:min-h-9 [&>button]:text-accent'>
      <button
        type='button'
        disabled={!offset}
        onClick={() => set(offset - size)}
      >
        {t('上一页', 'Previous')}
      </button>
      <small aria-live='polite'>{offset / size + 1}</small>
      <button type='button' disabled={!more} onClick={() => set(offset + size)}>
        {t('下一页', 'Next')}
      </button>
    </div>
  )
}

export function PageList<T>({
  lang,
  rows,
  render,
  rowHeight,
  reserved,
}: {
  lang: Locale
  rows: T[]
  render: (row: T, index: number) => React.ReactNode
  rowHeight: number
  reserved: number
}) {
  const { offset, page, size } = usePager(rowHeight, reserved, reserved + 110)
  const start = Math.min(
    offset,
    Math.max(0, Math.floor((rows.length - 1) / size) * size)
  )
  return (
    <>
      {rows.slice(start, start + size).map(render)}
      <Pager
        lang={lang}
        size={size}
        offset={start}
        set={page}
        more={start + size < rows.length}
      />
    </>
  )
}
