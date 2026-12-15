import { env } from 'cloudflare:workers'
import type { z } from 'zod'
import {
  makeDraft,
  pathFor,
  type readerKey,
  type SiteInfo,
} from '../../shared/content'
import { prefix } from '../../shared/paths'
import { excerptText } from '../../shared/markdown'
import { draftBackup, revisionBackup } from '../../shared/archive'
import { renderRevision } from '../content'
import { restoreStatements } from '../backup'
import { passwordDigest } from '../reader'
import { markSamples } from './cleanup'
import { stories, type Story } from './stories'
import { extras, notes, showcaseItems } from './journal'

const art = import.meta.glob<string>('./art/*.webp', {
  eager: true,
  query: '?inline',
  import: 'default',
})
const uuid = () => crypto.randomUUID()
type Key = z.infer<typeof readerKey>

export async function installSample(
  create: D1PreparedStatement,
  site: SiteInfo,
  keys: { zh_cn: Key; en: Key },
  origin: string
) {
  const now = Date.now()
  const batch = uuid()
  const rows: { kind: string; id: string; payload: string }[] = []
  function stage(kind: string, id: string, value: unknown) {
    rows.push({
      kind,
      id,
      payload: typeof value === 'string' ? value : JSON.stringify(value),
    })
  }
  const pictures: Record<string, string> = {}
  const files = Object.entries(art).map(([path, uri]) => {
    const name = path.slice('./art/'.length)
    const id = uuid()
    pictures[name] = id
    const data = Buffer.from(uri.split(',')[1], 'base64')
    stage('media', id, {
      name,
      size: data.length,
      mime: 'image/webp',
      owner: null,
      created_at: now,
    })
    return { id, data }
  })
  const comments = []
  const showcases = showcaseItems(pictures, origin, site.locale)
  let drafts = 0
  let revisions = 0
  // 本地时钟早于文集结尾时，将全套日期等距前移。
  const offset = Math.max(0, Date.parse('2026-12-09T00:00:00Z') - now)
  const collection: Story[] = [...stories, ...notes, ...extras]
  for (const story of collection) {
    const contentId = uuid()
    const date = Date.parse(story.date + 'T08:00:00Z') - offset
    for (const i of [0, 1] as const) {
      const locale = i ? 'en' : 'zh-CN'
      const base = prefix(locale, site.locale)
      const localize = (text: string) =>
        text
          .replaceAll('](/', '](' + base + '/')
          .replace(/\]\(art\/([\w.-]+)\)/g, (_, name) => {
            if (!pictures[name]) throw new Error('Missing illustration ' + name)
            return '](/media/' + pictures[name] + ')'
          })
      const key = story.state === 'password' ? (i ? keys.en : keys.zh_cn) : null
      const live = story.state !== 'draft' && story.state !== 'trash'
      const history = story.history ?? []
      const markdown = localize(story.body[i])
      const entry = {
        ...makeDraft(locale, story.kind, contentId),
        title: story.title[i],
        slug: story.slug,
        tags: story.tags?.[i] ?? '',
        description:
          story.summary?.[i] ?? excerptText(markdown.split('\n\n')[0], ''),
        markdown,
        version: history.length + 1,
      }
      const versions = [
        ...history.map(h => ({
          title: h.title[i],
          markdown: localize(h.body[i]),
        })),
        { title: entry.title, markdown },
      ]
      let current: string | null = null
      if (live)
        for (const [index, v] of versions.entries()) {
          current = uuid()
          const record = revisionBackup.parse({
            ...entry,
            ...v,
            id: current,
            translation_id: entry.id,
            version: index + 1,
            created_at: date - (history.length - index) * 86400000,
          })
          const { html, images } = renderRevision(record.markdown)
          stage('revision', current, { ...record, images })
          stage('html', current, html)
          revisions++
        }
      if (story.addendum) {
        entry.markdown += '\n\n' + story.addendum[i]
        entry.version++
      }
      const meta = {
        id: entry.id,
        version: entry.version,
        created_at: date - history.length * 86400000,
        updated_at: story.addendum ? now : date,
        comments_open: 1,
        import_key: null,
        series_name: story.series?.[i] ?? null,
        position: story.series?.[2] ?? null,
        path: live ? pathFor(entry, site.locale) : null,
        current_revision: current,
        trashed_at: story.state === 'trash' ? date : null,
        published_at: live
          ? story.state === 'scheduled'
            ? now + 30 * 86400000
            : date
          : null,
        visibility: key
          ? 'password'
          : story.state === 'unlisted' || story.state === 'private'
            ? story.state
            : 'public',
        reader_salt: key?.salt ?? null,
        reader_digest: key ? passwordDigest(key.proof) : null,
      }
      const aliases = story.alias ? [base + '/posts/' + story.alias] : []
      stage(
        'draft',
        entry.id,
        draftBackup.parse({
          entry: {
            ...entry,
            draft_visibility: meta.visibility,
            draft_publish_at:
              story.state === 'scheduled' ? meta.published_at : null,
          },
          meta,
          aliases,
        })
      )
      drafts++
      if (story.comment)
        comments.push({
          id: uuid(),
          translation_id: entry.id,
          parent_id: null,
          name: i ? 'Reed (sample)' : '芦苇（示例）',
          body: story.comment[i],
          state: 'pending',
          author: 0,
          created_at: date + 3600000,
          read_at: null,
        })
    }
  }
  stage('comments', '0', comments)
  stage('showcases', '0', showcases)
  const plan = {
    site,
    drafts,
    revisions,
    media: files.length,
    features: {
      comments_enabled: 0,
      analytics: 0,
      extensions: 7,
      comments: comments.length,
      showcases: showcases.length,
      daily_views: 0,
    },
  }
  const statements = [
    create,
    env.DB.prepare(`insert into restore_stage(batch,kind,id,payload)
    select ?,value->>'$.kind',value->>'$.id',value->>'$.payload' from json_each(?)`).bind(
      batch,
      JSON.stringify(rows)
    ),
    ...restoreStatements(batch, plan),
    ...markSamples(),
  ]
  try {
    for (const { id, data } of files) await env.MEDIA.put(id, data)
    await env.DB.batch(statements)
  } catch (error) {
    await env.MEDIA.delete(files.map(f => f.id))
    throw error
  }
}
