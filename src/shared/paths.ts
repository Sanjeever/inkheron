import type { Locale } from './content'
export function siteIcon(id: string | null) {
  return id === null ? '/heron.svg' : '/media/' + id
}
export function prefix(lang: Locale, base: Locale) {
  return lang === base ? '' : lang === 'en' ? '/en' : '/zh-CN'
}
export function groupKey(name: string) {
  return Array.from(new TextEncoder().encode(name), v =>
    v.toString(16).padStart(2, '0')
  ).join('')
}
export function splitTags(input: string) {
  return input
    .split(/[,，]/)
    .map(s => s.trim())
    .filter(Boolean)
}
