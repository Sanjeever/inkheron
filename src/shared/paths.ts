import type { Locale } from './content'
export const sections = { projects: 1, albums: 2, profile: 4 }
export function labels(lang: Locale) {
  return lang === 'en'
    ? { projects: 'Projects', albums: 'Albums', profile: 'Profile' }
    : { projects: '项目', albums: '唱片墙', profile: '个人简介' }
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
