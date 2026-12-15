import { useEffect, useRef, useState } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { diagrams } from './diagrams'

export function MarkdownPreview({
  lang,
  locale,
  markdown,
}: {
  lang: Locale
  locale: Locale
  markdown: string
}) {
  const output = useRef<HTMLElement>(null)
  const renderer = useRef<Worker>(null)
  const [html, preview] = useState<string | null>('')
  useEffect(() => {
    const worker = new Worker(new URL('./preview.worker.ts', import.meta.url), {
      type: 'module',
    })
    renderer.current = worker
    worker.onmessage = e => preview(e.data)
    worker.onerror = () => preview(null)
    return () => worker.terminate()
  }, [])
  useEffect(() => {
    const timer = setTimeout(
      () => renderer.current!.postMessage(markdown),
      markdown.length > 50000 ? 400 : 140
    )
    return () => clearTimeout(timer)
  }, [markdown])
  useEffect(() => {
    if (output.current) return diagrams(output.current)
  }, [html])
  if (html === null)
    return <p role='alert'>{words(lang)('无法渲染预览', 'Preview failed')}</p>
  return (
    <article
      ref={output}
      lang={locale}
      className='prose'
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
