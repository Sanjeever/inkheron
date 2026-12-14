import {
  BlobReader,
  BlobWriter,
  TextReader,
  TextWriter,
  ZipReader,
  ZipWriter,
} from '@zip.js/zip.js'
import { z } from 'zod'
import {
  catalog,
  draftBackup,
  revisionBackup,
  chunk,
  chunkSize,
  sections,
} from '../shared/archive'
import { api } from './api'

type Progress = (current: number, total: number) => void
const manifest = catalog.safeExtend({ batch: z.uuid() })
function* chunks(data: z.infer<typeof catalog>) {
  if (!data.features) return
  for (const kind of sections)
    for (let offset = 0; offset < data.features[kind]; offset += chunkSize)
      yield { kind, offset, name: kind + '/' + offset + '.json' }
}
const load = async () => catalog.parse(await api('backup'))
const count = (data: z.infer<typeof catalog>) =>
  data.drafts.length +
  data.revisions.length +
  data.media.length +
  sections.reduce(
    (n, k) => n + Math.ceil((data.features?.[k] ?? 0) / chunkSize),
    0
  )
export async function exportSite(password: string, progress: Progress) {
  const snapshot = await load()
  const total = count(snapshot)
  let current = 0
  const zip = new ZipWriter(new BlobWriter('application/zip'), {
    password,
    encryptionStrength: 3,
    useWebWorkers: false,
  })
  const write = (name: string, value: unknown) =>
    zip.add(name, new TextReader(JSON.stringify(value)))
  await write('manifest.json', { ...snapshot, batch: crypto.randomUUID() })
  for (const { kind, offset, name } of chunks(snapshot)) {
    const part = chunk.parse(
      await api('backup/records?kind=' + kind + '&offset=' + offset)
    )
    if (
      part.rows.length !==
      Math.min(chunkSize, snapshot.features![kind] - offset)
    )
      throw new Error('changed')
    await write(name, part)
    progress(++current, total)
  }
  for (const meta of snapshot.drafts) {
    const entry = await api('posts/' + meta.id)
    const aliases = snapshot.aliases
      .filter(a => a.translation_id === meta.id)
      .map(a => a.path)
    await write(
      'drafts/' + meta.id + '.json',
      draftBackup.parse({ entry, meta, aliases })
    )
    progress(++current, total)
  }
  for (const meta of snapshot.revisions) {
    const row = await api<Record<string, unknown>>(
      'posts/' + meta.translation_id + '/' + meta.id
    )
    await write(
      'revisions/' + meta.id + '.json',
      revisionBackup.parse({ ...row, ...meta })
    )
    progress(++current, total)
  }
  for (const image of snapshot.media) {
    const response = await fetch('/media/' + image.id)
    if (!response.ok) throw new Error('archive')
    const blob = await response.blob()
    if (blob.size !== image.size || blob.type !== image.mime)
      throw new Error('archive')
    await zip.add('media/' + image.id, new BlobReader(blob), { level: 0 })
    progress(++current, total)
  }
  if (JSON.stringify(snapshot) !== JSON.stringify(await load()))
    throw new Error('changed')
  const file = await zip.close()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'inkheron-' + new Date().toISOString().slice(0, 10) + '.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

export async function restoreSite(
  file: File,
  password: string,
  progress: Progress
) {
  if ((await load()).drafts.length) throw new Error('nonempty')
  const zip = new ZipReader(new BlobReader(file), {
    password,
    checkSignature: true,
    useWebWorkers: false,
  })
  try {
    const entries = await zip.getEntries()
    const files = new Map(entries.map(e => [e.filename, e]))
    function entry(name: string, max: number) {
      const e = files.get(name)
      if (!e || e.directory || !e.encrypted || e.uncompressedSize > max)
        throw new Error('archive')
      return e
    }
    const read = async (name: string) =>
      JSON.parse(
        await entry(name, 16 * 1024 * 1024).getData(new TextWriter())
      ) as unknown
    const snapshot = manifest.parse(await read('manifest.json'))
    const total = count(snapshot)
    if (files.size !== total + 1 || entries.length !== files.size)
      throw new Error('archive')
    const base = 'backup/' + snapshot.batch + '/'
    let current = 0
    for (const { kind, offset, name } of chunks(snapshot)) {
      const part = chunk.parse(await read(name))
      if (
        part.kind !== kind ||
        part.offset !== offset ||
        part.rows.length !==
          Math.min(chunkSize, snapshot.features![kind] - offset)
      )
        throw new Error('archive')
      await api(base + 'records', 'POST', part)
      progress(++current, total)
    }
    for (const meta of snapshot.drafts) {
      const item = draftBackup.parse(await read('drafts/' + meta.id + '.json'))
      if (JSON.stringify(item.meta) !== JSON.stringify(meta))
        throw new Error('archive')
      await api(base + 'draft', 'POST', item)
      progress(++current, total)
    }
    for (const meta of snapshot.revisions) {
      const row = revisionBackup.parse(
        await read('revisions/' + meta.id + '.json')
      )
      if (
        meta.id !== row.id ||
        meta.translation_id !== row.translation_id ||
        meta.version !== row.version
      )
        throw new Error('archive')
      await api(base + 'revision', 'POST', row)
      progress(++current, total)
    }
    for (const item of snapshot.media) {
      const blob = await entry('media/' + item.id, item.size).getData(
        new BlobWriter(item.mime)
      )
      if (blob.size !== item.size) throw new Error('archive')
      const query = new URLSearchParams({
        id: item.id,
        ...(item.owner ? { owner: item.owner } : {}),
        name: item.name,
        created_at: String(item.created_at),
      })
      await api(
        base + 'media?' + query,
        'PUT',
        new File([blob], item.name, { type: item.mime })
      )
      progress(++current, total)
    }
    await api(base + 'commit', 'POST', {
      features: snapshot.features,
      site: snapshot.site,
      drafts: snapshot.drafts.length,
      revisions: snapshot.revisions.length,
      media: snapshot.media.length,
    })
  } catch (error) {
    if (
      error instanceof Error &&
      ['credentials', 'nonempty', 'conflict', 'server', 'large'].includes(
        error.message
      )
    )
      throw error
    throw new Error('archive', { cause: error })
  } finally {
    await zip.close()
  }
}
