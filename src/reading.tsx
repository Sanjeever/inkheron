import { useEffect, useRef, useState } from 'react'
import { BookOpen, Minus, Plus, Type, X } from 'lucide-react'
import type { Locale } from './shared/content'
import { words } from './shared/ui'

export const defaultReading = {
  size: 0,
  font: 'auto',
  spacing: 'normal',
  width: 'standard',
}
type Reading = typeof defaultReading
const preferenceKey = 'inkheron.reading'

export function ReadingSettings({
  lang,
  value,
  change,
}: {
  lang: Locale
  value: Reading
  change: (next: Reading) => void
}) {
  const t = words(lang)
  const menu = useRef<HTMLDetailsElement>(null)
  const [storageError, setError] = useState(false)
  const [baseSize, setBaseSize] = useState(18)
  useEffect(() => {
    const narrow = matchMedia('(max-width: 760px)')
    const size = () => setBaseSize(narrow.matches ? 16 : 18)
    narrow.addEventListener('change', size)
    size()
    try {
      const raw = localStorage.getItem(preferenceKey)
      if (raw) change(JSON.parse(raw))
    } catch {
      setError(true)
    }
    const close = (e: Event) => {
      if (
        menu.current?.open &&
        e.target instanceof Node &&
        !menu.current.contains(e.target)
      )
        menu.current.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    return () => {
      narrow.removeEventListener('change', size)
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
    }
  }, [change])
  const set = (patch: Partial<Reading>) => {
    const next = { ...value, ...patch }
    change(next)
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next))
      setError(false)
    } catch {
      setError(true)
    }
  }
  const title = t('阅读设置', 'Reading settings')
  const options = [
    [
      'font',
      t('字体', 'Font'),
      [
        ['auto', t('默认', 'Default')],
        ['serif', t('衬线', 'Serif')],
        ['sans', t('无衬线', 'Sans')],
      ],
    ],
    [
      'spacing',
      t('行距', 'Spacing'),
      [
        ['tight', t('紧凑', 'Tight')],
        ['normal', t('标准', 'Normal')],
        ['loose', t('宽松', 'Loose')],
      ],
    ],
    [
      'width',
      t('行宽', 'Width'),
      [
        ['narrow', t('窄', 'Narrow')],
        ['standard', t('标准', 'Normal')],
        ['wide', t('宽', 'Wide')],
      ],
    ],
  ] as const
  return (
    <details
      ref={menu}
      className='reading-menu relative'
      onKeyDown={e => {
        if (e.key === 'Escape' && menu.current) {
          menu.current.open = false
          menu.current.querySelector('summary')?.focus()
        }
      }}
    >
      <summary
        className='button button--icon list-none'
        aria-label={title}
        title={title}
      >
        <Type size={17} />
      </summary>
      <div className='reading-menu__panel absolute top-[calc(100%+10px)] right-0 z-4 grid max-h-[calc(100dvh-80px)] w-[min(326px,100vw-32px)] gap-[15px] overflow-auto overscroll-contain rounded-[10px] border border-line bg-overlay p-4.5 text-[13px] text-fg shadow-overlay'>
        <div className='flex items-center justify-between gap-2.5'>
          <h2 className='text-[14px]'>{title}</h2>
          <button
            className='text-muted'
            type='button'
            onClick={() => set(defaultReading)}
          >
            {t('重置', 'Reset')}
          </button>
        </div>
        <div className='flex items-center justify-between gap-2.5'>
          <span className='text-muted'>{t('字号', 'Size')}</span>
          <div className='reading-menu__size flex items-center gap-[7px]'>
            <button
              className='button button--icon'
              aria-label={t('减小字号', 'Smaller text')}
              disabled={value.size <= -2}
              onClick={() => set({ size: value.size - 1 })}
            >
              <Minus size={15} />
            </button>
            <output className='min-w-[3ch] text-center font-mono leading-[normal]'>
              {baseSize + value.size}px
            </output>
            <button
              className='button button--icon'
              aria-label={t('增大字号', 'Larger text')}
              disabled={value.size >= 6}
              onClick={() => set({ size: value.size + 1 })}
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
        {options.map(([key, label, choices]) => (
          <div
            key={key}
            className='reading-menu__row flex items-center justify-between gap-2.5'
            data-option={key}
          >
            <span className='text-muted'>{label}</span>
            <div
              className='reading-menu__choices grid w-[73%] grid-cols-3 rounded-lg bg-surface p-0.5 text-muted'
              role='group'
              aria-label={label}
            >
              {choices.map(([id, text]) => (
                <button
                  className='min-h-8 rounded-control text-[12px] enabled:hover:text-fg'
                  key={id}
                  aria-pressed={id === value[key]}
                  onClick={() => set({ [key]: id })}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ))}
        {storageError && (
          <p role='alert'>
            {t(
              '浏览器无法保存阅读设置。',
              'Reading preferences could not be saved.'
            )}
          </p>
        )}
      </div>
    </details>
  )
}

export function ResumeReading({ id, lang }: { id: string; lang: Locale }) {
  const t = words(lang)
  const [saved, setSaved] = useState(0)
  const key = 'inkheron.progress.' + id
  useEffect(() => {
    const article = document.querySelector('article')
    if (!article) return
    let progress: number
    try {
      progress = Number(localStorage.getItem(key))
    } catch (error) {
      console.warn('Cannot read the saved reading position', error)
      return
    }
    if (!location.hash && window.scrollY < 32 && progress > 0 && progress < 1)
      setSaved(progress)
    let moved = false
    const onScroll = () => {
      moved = true
      if (window.scrollY > 100) setSaved(0)
    }
    // 用正文相对位置适应字号和视口变化。没有滚动时保留上次记录。
    const save = () => {
      if (!moved) return
      const rect = article.getBoundingClientRect()
      try {
        if (
          -rect.top > window.innerHeight / 2 &&
          rect.bottom > window.innerHeight + 60
        ) {
          localStorage.setItem(key, String(-rect.top / rect.height))
        } else localStorage.removeItem(key)
        moved = false
      } catch (error) {
        console.warn('Cannot save the reading position', error)
      }
    }
    const onHide = () => {
      if (document.hidden) save()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      save()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [key])
  if (!saved) return null
  return (
    <div className='resume fixed bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-[10px] border border-line bg-overlay py-1 pr-[5px] pl-3.5 text-[13px] whitespace-nowrap shadow-overlay'>
      <button
        onClick={() => {
          const rect = document
            .querySelector('article')
            ?.getBoundingClientRect()
          if (rect) window.scrollBy(0, rect.top + saved * rect.height)
          setSaved(0)
        }}
      >
        <BookOpen size={15} />
        {t('继续阅读', 'Resume reading')} · {Math.round(saved * 100)}%
      </button>
      <button
        aria-label={t('清除阅读位置', 'Clear reading position')}
        className='button button--icon'
        onClick={() => {
          localStorage.removeItem(key)
          setSaved(0)
        }}
      >
        <X size={14} />
      </button>
    </div>
  )
}
