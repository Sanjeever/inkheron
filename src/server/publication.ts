import { env } from 'cloudflare:workers'
import { pathFor, publish } from '../shared/content'
import { render } from '../shared/markdown'
import { HttpError, json } from './http'
import { readDraft } from './drafts'
import { readSite } from './site'

export async function publishDraft(id: string, input: unknown) {
  const options = publish.parse(input)
  const db = env.DB
  const d = await readDraft(id)
  if (d.version !== options.version || d.trashed_at)
    throw new HttpError(409, 'conflict')
  const info = await readSite()
  const now = Date.now()
  const publishedAt =
    options.published_at ??
    d.draft_publish_at ??
    (d.published_at && d.published_at <= now ? d.published_at : now)
  const path = info && pathFor(d, info.locale)
  if (!path || !d.title.trim() || !d.markdown.trim())
    throw new HttpError(422, 'incomplete')
  const rid = crypto.randomUUID()
  if (d.published_at && d.published_at <= now && publishedAt > now)
    throw new HttpError(409, 'scheduled')
  const existing = await db
    .prepare(
      'select id from content_revisions where translation_id=? and version=?'
    )
    .bind(id, d.version)
    .first<{ id: string }>()
  const activate = db
    .prepare(`update content_translations set current_revision=?,path=?,published_at=?,visibility=?,reader_salt=null,reader_digest=null,password_listed=0 where id=? and trashed_at is null
    and exists(select 1 from content_drafts where id=? and version=?)`)
    .bind(
      existing?.id ?? rid,
      path,
      publishedAt,
      options.visibility,
      id,
      id,
      d.version
    )
  const syncPlan = db
    .prepare(`update content_drafts set draft_visibility=?,draft_publish_at=?
      where id=? and version=? and exists(select 1 from content_translations where id=? and current_revision=? and trashed_at is null)`)
    .bind(
      options.visibility,
      publishedAt > now ? publishedAt : null,
      id,
      d.version,
      id,
      existing?.id ?? rid
    )
  try {
    if (existing) {
      const [result] = await db.batch([activate, syncPlan])
      if (!result.meta.changes) throw new HttpError(409, 'conflict')
      return json({ path })
    }
    const { html, images } = renderRevision(d.markdown)
    const batch = await db.batch([
      db
        .prepare(`insert into content_revisions(id,translation_id,version,title,description,tags,markdown,created_at)
        select ?,id,version,title,description,tags,markdown,? from content_drafts where id=? and version=?`)
        .bind(rid, now, id, d.version),
      db
        .prepare('insert into content_renders(id,html) values(?,?)')
        .bind(rid, html),
      db
        .prepare(
          'insert into media_references(revision_id,media_id) select ?,value from json_each(?)'
        )
        .bind(rid, JSON.stringify(images)),
      activate,
      syncPlan,
      db
        .prepare(`delete from content_revisions where translation_id=? and id not in
        (select id from content_revisions where translation_id=? order by version desc limit 20)`)
        .bind(id, id),
    ])
    if (!batch[batch.length - 3].meta.changes)
      throw new HttpError(409, 'conflict')
  } catch (e) {
    if (
      String(e).includes('content_translations.path') ||
      String(e).includes('reserved path')
    )
      throw new HttpError(409, 'path')
    if (String(e).includes('constraint')) throw new HttpError(409, 'conflict')
    throw e
  }
  return json({ path })
}
export function renderRevision(markdown: string) {
  const html = render(markdown)
  if (new TextEncoder().encode(html).length > 1_950_000)
    throw new HttpError(413, 'large')
  const images = [
    ...new Set(
      Array.from(html.matchAll(/src="\/media\/([a-f0-9-]+)"/g), m => m[1])
    ),
  ]
  return { html, images }
}
