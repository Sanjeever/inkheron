import { ZipReader, BlobReader } from '@zip.js/zip.js'
import { markdownLanguage } from '@codemirror/lang-markdown'
import {
  draft,
  locale,
  makeDraft,
  slugify,
  visibility,
  type Locale,
} from '../shared/content'
import { readMarkdown } from './files'
const mime: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  avif: 'image/avif',
  webp: 'image/webp',
}
const md = /\.(md|markdown)$/i
export async function unpack(files: File[]) {
  const assets = new Map<string, File>()
  let total = 0
  function check(path: string, size: number) {
    if (
      !path ||
      path.startsWith('/') ||
      path.includes('\\') ||
      path.split('/').includes('..') ||
      assets.has(path)
    )
      throw new Error('invalid')
    if (
      (total += size) > 64 * 1024 * 1024 ||
      size > (md.test(path) ? 1500000 : 10485760) ||
      assets.size >= 300
    )
      throw new Error('large')
  }
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) {
      check(file.name, file.size)
      assets.set(file.name, file)
      continue
    }
    if (file.size > 64 * 1024 * 1024) throw new Error('large')
    const zip = new ZipReader(new BlobReader(file), {
      checkSignature: true,
      useWebWorkers: false,
    })
    try {
      let count = 0
      for await (const entry of zip.getEntriesGenerator()) {
        if (++count > 500) throw new Error('large')
        const path = entry.filename
        if (entry.directory || path.startsWith('__MACOSX/')) continue
        const type = mime[path.split('.').pop()!.toLowerCase()]
        if (!type && !md.test(path)) continue
        check(path, entry.uncompressedSize)
        const chunks: BlobPart[] = []
        let size = 0
        await entry.getData(
          new WritableStream<Uint8Array>({
            write(chunk) {
              size += chunk.length
              if (size > entry.uncompressedSize) throw new Error('large')
              chunks.push(new Uint8Array(chunk))
            },
          })
        )
        assets.set(
          path,
          new File(chunks, path.split('/').pop()!, {
            type: type ?? 'text/markdown',
          })
        )
      }
    } finally {
      await zip.close()
    }
  }
  const names = Array.from(assets.keys()).filter(name => md.test(name))
  if (!names.length || names.length > 100) throw new Error('invalid')
  return { names, assets }
}
export function prepare(
  path: string,
  source: string,
  base: Locale,
  groups: Map<string, string>,
  assets: Map<string, File>
) {
  const { meta, ...data } = readMarkdown(source)
  const stem = path.replace(md, '')
  const post = /^((?:[^/]+\/)*?)(?:(en|zh-CN|zh)\/)?posts\/(.+)$/.exec(stem)
  if (post && /^drafts\//i.test(post[3])) throw new Error('draft_folder')
  const directoryLanguage =
    post &&
    (post[2] ||
      (assets.has(post[1] + 'en/posts/' + post[3] + path.slice(stem.length))
        ? 'zh-CN'
        : base))
  const suffix = /\.(en|zh-CN|zh)$/i.exec(stem)
  const language = String(
    meta?.language ??
      meta?.lang ??
      meta?.locale ??
      suffix?.[1] ??
      directoryLanguage ??
      base
  )
  const lang = locale.parse(
    /^zh(-cn)?$/i.test(language) ? 'zh-CN' : language.toLowerCase()
  )
  const key = String(
    meta?.translation_key ??
      meta?.translationKey ??
      meta?.id ??
      (post ? post[1] + 'posts/' + post[3] : stem).replace(
        /\.(en|zh-CN|zh)$/i,
        ''
      )
  )
  if (!groups.has(key)) groups.set(key, crypto.randomUUID())
  const kind = draft.shape.kind.parse(meta?.type ?? meta?.kind ?? 'post')
  const title = data.title || stem.split('/').pop()!
  const slug = slugify(
    data.slug ||
      (post
        ? post[3]
            .replace(/\.(en|zh-CN|zh)$/i, '')
            .split('/')
            .pop()!
        : title)
  )
  const original_path =
    post &&
    kind === 'post' &&
    /^[\p{L}\p{N}-]+(?:\/[\p{L}\p{N}-]+)*$/u.test(post[3])
      ? '/' + (post[2] ? post[2] + '/' : '') + 'posts/' + post[3]
      : null
  const entry = draft.parse({
    ...makeDraft(lang, kind, groups.get(key)),
    ...data,
    draft_visibility: visibility.parse(meta?.visibility ?? 'public'),
    ...(meta?.password_listed !== undefined
      ? { draft_password_listed: meta.password_listed }
      : {}),
    title,
    slug,
  })
  if (!slug || !entry.markdown.trim()) throw new Error('incomplete')
  const raw = meta?.published_at ?? meta?.date ?? meta?.pubDate
  const date =
    raw == null ? null : typeof raw === 'number' ? raw : Date.parse(raw)
  if (
    date !== null &&
    (!Number.isSafeInteger(date) || date < 0 || date > 253402300799999)
  )
    throw new Error('invalid')
  const links: { from: number; to: number; file: File }[] = []
  let hasHtml = false
  markdownLanguage.parser.parse(data.markdown).iterate({
    enter(node) {
      if (node.name === 'HTMLBlock' || node.name === 'HTMLTag') hasHtml = true
      if (node.name !== 'URL' || node.node.parent?.name !== 'Image') return
      const ref = data.markdown.slice(node.from, node.to).replace(/^<|>$/g, '')
      if (/^(https?:|data:|\/\/|\/media\/)/i.test(ref)) return
      const name = decodeURIComponent(
        new URL(ref, new URL(path, 'https://import.invalid/')).pathname.slice(1)
      )
      const file =
        assets.get(name) ??
        (post && ref.startsWith('/')
          ? assets.get(post[1] + 'public/' + name)
          : undefined)
      if (!file || !file.type.startsWith('image/'))
        throw new Error('missing_image')
      links.push({ from: node.from, to: node.to, file })
    },
  })
  const canPublish =
    !hasHtml && !meta?.draft && entry.draft_visibility === 'public'
  return { entry, date, links, original_path, hasHtml, canPublish }
}
