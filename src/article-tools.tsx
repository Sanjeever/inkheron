import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Copy, List } from 'lucide-react'
import type { Locale } from './shared/content'
import { words } from './shared/ui'

function CopyCode({ block, lang }: { block: HTMLPreElement; lang: Locale }) {
  const t = words(lang)
  const [status, setStatus] = useState<'ready' | 'copied' | 'error'>('ready')
  const label =
    status === 'copied'
      ? t('已复制', 'Copied')
      : status === 'error'
        ? t('复制失败', 'Copy failed')
        : t('复制代码', 'Copy code')
  useEffect(() => {
    if (status === 'ready') return
    const timeout = setTimeout(() => setStatus('ready'), 2200)
    return () => clearTimeout(timeout)
  }, [status])
  return createPortal(
    <button
      className='icon copyCode'
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            block.querySelector('code')!.textContent
          )
          setStatus('copied')
        } catch {
          setStatus('error')
        }
      }}
    >
      {status === 'error' ? (
        label
      ) : status === 'copied' ? (
        <Check size={15} />
      ) : (
        <Copy size={15} />
      )}
    </button>,
    block
  )
}

export function ArticleTools({ lang }: { lang: Locale }) {
  const title = words(lang)('本文目录', 'On this page')
  const [sections, setSections] = useState<HTMLElement[]>([])
  const [blocks, setBlocks] = useState<HTMLPreElement[]>([])
  const [active, select] = useState('')
  const inline = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const article = document.querySelector('article')!
    const prepare = (image: HTMLImageElement) => {
      if (image.closest('a')) return
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.setAttribute('aria-haspopup', 'dialog')
      image.setAttribute(
        'aria-label',
        words(lang)('放大图片', 'Enlarge image') +
          (image.alt ? ' · ' + image.alt : '')
      )
    }
    article.querySelectorAll('img').forEach(prepare)
    if (import.meta.env.SSR) return
    const charts = article.querySelectorAll('pre > code.language-mermaid')
    if (!charts.length) return
    // 任一图表接近视口时才加载渲染器，同一篇文章共用一个 Worker。
    let disposed = false
    let stop: (() => void) | undefined
    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(entry => entry.isIntersecting)) return
        observer.disconnect()
        void import('./client/diagrams').then(({ diagrams }) => {
          if (!disposed) stop = diagrams(article, prepare)
        })
      },
      { rootMargin: '600px 0px' }
    )
    charts.forEach(chart => observer.observe(chart))
    return () => {
      disposed = true
      observer.disconnect()
      stop?.()
    }
  }, [lang])
  useEffect(() => {
    const article = document.querySelector('article')!
    const headings = Array.from(
      article.querySelectorAll<HTMLElement>('h2[id],h3[id]')
    )
    setSections(headings)
    setBlocks(
      Array.from(article.querySelectorAll<HTMLPreElement>('pre')).filter(b =>
        b.querySelector('code')
      )
    )
    if (headings.length < 2) return
    const current = () => {
      let low = 0,
        high = headings.length
      while (low < high) {
        const i = (low + high) >>> 1
        if (headings[i].getBoundingClientRect().top <= 60) low = i + 1
        else high = i
      }
      select(headings[Math.max(0, low - 1)].id)
    }
    const resize = new ResizeObserver(current)
    resize.observe(article)
    window.addEventListener('scroll', current, { passive: true })
    current()
    return () => {
      window.removeEventListener('scroll', current)
      resize.disconnect()
    }
  }, [])
  const links = sections.map(h => (
    <a
      key={h.id}
      href={'#' + h.id}
      aria-current={active === h.id ? 'location' : undefined}
      className={h.tagName === 'H3' ? 'nested' : undefined}
      onClick={() => {
        if (inline.current) inline.current.open = false
      }}
    >
      {h.textContent}
    </a>
  ))
  return (
    <>
      {links.length > 1 && (
        <>
          <aside className='desktopOutline'>
            <nav className='chapters' aria-label={title}>
              {links}
            </nav>
          </aside>
          <details className='inlineOutline' ref={inline}>
            <summary>
              <List size={16} aria-hidden />
              {title}
              <ChevronDown size={16} aria-hidden />
            </summary>
            <nav className='chapters' aria-label={title}>
              {links}
            </nav>
          </details>
        </>
      )}
      {blocks.map((block, index) => (
        <CopyCode key={index} block={block} lang={lang} />
      ))}
    </>
  )
}
