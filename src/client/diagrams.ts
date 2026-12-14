// SVG 以图片方式隔离，解析失败时保留原始代码。
export function diagrams(
  root: HTMLElement,
  prepare?: (image: HTMLImageElement) => void
) {
  const blocks = Array.from(
    root.querySelectorAll<HTMLElement>(
      'pre:not([hidden]) > code.language-mermaid'
    )
  )
  if (!blocks.length) return
  const worker = new Worker(new URL('./diagram.worker.ts', import.meta.url), {
    type: 'module',
  })
  let index = 0
  const timeout = setTimeout(() => worker.terminate(), 15000)
  function next() {
    const block = blocks[index]
    if (!block) {
      clearTimeout(timeout)
      worker.terminate()
      return
    }
    worker.postMessage(block.textContent)
  }
  worker.onmessage = ({ data }: MessageEvent<string>) => {
    const code = blocks[index++]
    if (data && code.isConnected) {
      const image = new Image()
      image.alt = code.textContent
      image.className = 'diagram'
      image.onload = () => {
        if (code.isConnected) {
          prepare?.(image)
          code.parentNode!.parentNode!.insertBefore(image, code.parentNode)
          code.parentElement!.hidden = true
        }
      }
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data)
    }
    next()
  }
  next()
  return () => {
    clearTimeout(timeout)
    worker.terminate()
  }
}
