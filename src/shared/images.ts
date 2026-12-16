export const imageTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
] as const
export const imageLimit = 10 * 1024 * 1024

export function imageDisplay(url: string) {
  const width = /#width=([1-9]\d{0,3})$/.exec(url)
  return { src: width ? url.slice(0, width.index) : url, width: width?.[1] }
}
