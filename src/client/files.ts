import { parse, stringify } from 'yaml'
import type { Draft } from '../shared/content'

export function readMarkdown(source: string) {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)
  const meta = front ? parse(front[1], { maxAliasCount: 10 }) : {}
  let body = source.slice(front?.[0].length ?? 0).trimStart()
  const heading = /^# (.+)(?:\r?\n|$)/.exec(body)
  const title = String(meta?.title ?? heading?.[1] ?? '')
  if (heading && heading[1].trim() === title)
    body = body.slice(heading[0].length).trimStart()
  const summary = /^<!-- DESC SEP -->([\s\S]*?)<!-- DESC SEP -->/.exec(body)
  return {
    meta,
    title,
    slug: String(meta?.slug ?? ''),
    description: String(meta?.description ?? summary?.[1]?.trim() ?? ''),
    tags: Array.isArray(meta?.tags)
      ? meta.tags.join(', ')
      : String(meta?.tags ?? ''),
    markdown: body.slice(summary?.[0].length ?? 0).trimStart(),
  }
}
export function fromMarkdown(source: string) {
  const { title, slug, description, tags, markdown } = readMarkdown(source)
  return { title, slug, description, tags, markdown }
}

export function toMarkdown(d: Draft, publishedAt?: number | null) {
  const { title, description, slug, tags, content_id, kind, locale } = d
  const header = stringify({
    id: content_id,
    type: kind,
    draft: true,
    visibility: d.draft_visibility,
    password_listed: d.draft_password_listed,
    title,
    slug,
    language: locale,
    description,
    ...(publishedAt != null
      ? { date: new Date(publishedAt).toISOString() }
      : {}),
    tags: tags
      .split(/[,，]/)
      .map(s => s.trim())
      .filter(Boolean),
  })
  return '---\n' + header + '---\n\n' + d.markdown
}

export function downloadDraft(d: Draft) {
  const url = URL.createObjectURL(
    new Blob([toMarkdown(d)], {
      type: 'text/markdown',
    })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = (d.slug || d.id) + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
