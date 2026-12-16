import { renderMermaidSVG } from 'beautiful-mermaid'
// 防止 ELK 将图表 Worker 当成自己的布局线程，覆盖消息处理器。
const scope = self
scope.onmessage = ({ data }: MessageEvent<string>) => {
  try {
    Object.defineProperty(globalThis, 'document', { value: null })
    Object.defineProperty(globalThis, 'self', { value: scope, writable: true })
    scope.postMessage(data.length <= 12000 ? renderMermaidSVG(data) : '')
  } catch {
    scope.postMessage('')
  }
}
