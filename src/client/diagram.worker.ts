import { renderMermaidSVG } from 'beautiful-mermaid'
// ELK 在 Worker 内会接管 self.onmessage，显式使用其同步布局。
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
