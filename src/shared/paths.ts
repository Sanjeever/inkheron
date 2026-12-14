import type { Locale } from './content'
export function prefix(lang: Locale, base: Locale) {
  return lang === base ? '' : lang === 'en' ? '/en' : '/zh-CN'
}
export function splitTags(input: string) {
  return input
    .split(/[,，]/)
    .map(s => s.trim())
    .filter(Boolean)
}
