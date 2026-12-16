import type { Locale, MenuPage, MenuItem } from './content'
export function orderedMenu(saved: MenuItem[], pages: MenuPage[]) {
  const pending = new Set(pages.map(p => p.id))
  const entries = saved.filter(
    item => !('page_id' in item) || pending.delete(item.page_id)
  )
  for (const page_id of pending) entries.push({ page_id, hidden: false })
  return entries
}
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
