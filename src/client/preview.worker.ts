import { render } from '../shared/markdown'
self.onmessage = ({ data }: MessageEvent<string>) =>
  self.postMessage(render(data))
