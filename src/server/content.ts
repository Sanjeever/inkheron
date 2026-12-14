import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  draft,
  pathFor,
  publish,
  siteInfo,
  type Entry,
  type EntrySummary,
  type SiteInfo,
  type Locale,
  type PublicItem,
} from '../shared/content'
import { render } from '../shared/markdown'
import { HttpError, json } from './auth'
import { site } from './schema'

export function readSite() {
  return env.DB.prepare(
    'select name,author,locale,timezone,layout from site'
  ).first<SiteInfo>()
}
const metadata = `select t.id,t.content_id,t.locale,c.kind,t.path,t.published_at,t.visibility,t.trashed_at,
  d.title,d.slug,d.description,d.tags,d.version,d.updated_at,r.version as published_version`
const joins = `from content_translations t join contents c on t.content_id=c.id
  join content_drafts d on d.id=t.id left join content_revisions r on t.current_revision=r.id`
async function readDraft(id: string) {
  const item = await env.DB.prepare(
    metadata + ',d.markdown ' + joins + ' where t.id=?'
  )
    .bind(id)
    .first<Entry>()
  if (!item) throw new HttpError(404, 'missing')
  return item
}
async function save(input: unknown) {
  const d = draft.parse(input)
  const db = env.DB
  const now = Date.now()
  const params = [d.title, d.slug, d.description, d.tags, d.markdown, now]
  if (!d.version) {
    try {
      await db.batch([
        db
          .prepare(
            'insert into contents(id,kind,created_at) values (?,?,?) on conflict(id) do nothing'
          )
          .bind(d.content_id, d.kind, now),
        db
          .prepare(
            'insert into content_translations(id,content_id,locale) values(?,?,?)'
          )
          .bind(d.id, d.content_id, d.locale),
        db
          .prepare(
            'insert into content_drafts(id,version,title,slug,description,tags,markdown,updated_at) values(?,1,?,?,?,?,?,?)'
          )
          .bind(d.id, ...params),
      ])
    } catch (e) {
      if (String(e).includes('UNIQUE constraint'))
        throw new HttpError(409, 'conflict')
      throw e
    }
  } else {
    const result = await db
      .prepare(`update content_drafts set title=?,slug=?,description=?,tags=?,markdown=?,updated_at=?,version=version+1
      where id=? and version=? and exists(select 1 from content_translations where id=? and trashed_at is null)`)
      .bind(...params, d.id, d.version, d.id)
      .run()
    if (!result.meta.changes) throw new HttpError(409, 'conflict')
  }
  return json({ version: d.version + 1 })
}
async function publishDraft(id: string, input: unknown) {
  const options = publish.parse(input)
  const db = env.DB
  const d = await readDraft(id)
  if (d.version !== options.version || d.trashed_at)
    throw new HttpError(409, 'conflict')
  const info = await readSite()
  const path = info && pathFor(d, info.locale)
  if (!path || (!d.title.trim() && d.kind !== 'note') || !d.markdown.trim())
    throw new HttpError(422, 'incomplete')
  const rid = crypto.randomUUID()
  const now = Date.now()
  const publishedAt = options.published_at ?? d.published_at ?? now
  if (d.published_at && d.published_at <= now && publishedAt > now)
    throw new HttpError(409, 'scheduled')
  const existing = await db
    .prepare(
      'select id from content_revisions where translation_id=? and version=?'
    )
    .bind(id, d.version)
    .first<{ id: string }>()
  if (existing) {
    const result = await db
      .prepare(`update content_translations set current_revision=?,path=?,published_at=?,visibility=?
      where id=? and trashed_at is null and exists(select 1 from content_drafts where id=? and version=?)`)
      .bind(
        existing.id,
        path,
        publishedAt,
        options.visibility,
        id,
        id,
        d.version
      )
      .run()
    if (!result.meta.changes) throw new HttpError(409, 'conflict')
    return json({ path })
  }
  const html = render(d.markdown)
  if (new TextEncoder().encode(html).length > 1_950_000)
    throw new HttpError(413, 'large')
  const images = [
    ...new Set(
      Array.from(html.matchAll(/src="\/media\/([a-f0-9-]+)"/g), m => m[1])
    ),
  ]
  try {
    await db.batch([
      db
        .prepare(`insert into content_revisions(id,translation_id,version,title,description,tags,markdown,created_at)
        select ?,id,version,title,description,tags,markdown,? from content_drafts where id=? and version=?`)
        .bind(rid, now, id, d.version),
      db
        .prepare('insert into content_renders(id,html) values(?,?)')
        .bind(rid, html),
      ...images.map(key =>
        db
          .prepare(
            'insert into media_references(revision_id,media_id) values(?,?)'
          )
          .bind(rid, key)
      ),
      db
        .prepare(
          `update content_translations set current_revision=?,path=?,published_at=?,visibility=? where id=?`
        )
        .bind(rid, path, publishedAt, options.visibility, id),
      db
        .prepare(`delete from content_revisions where translation_id=? and id not in
        (select id from content_revisions where translation_id=? order by version desc limit 20)`)
        .bind(id, id),
    ])
  } catch (e) {
    if (String(e).includes('content_translations.path'))
      throw new HttpError(409, 'path')
    if (String(e).includes('constraint')) throw new HttpError(409, 'conflict')
    throw e
  }
  return json({ path })
}
export async function manage(request: Request, parts: string[]) {
  const [resource, id, action] = parts
  const db = env.DB
  const method = request.method
  if (resource === 'settings' && method === 'PUT') {
    const data = siteInfo.parse(await request.json())
    if (data.locale !== (await readSite())?.locale)
      throw new HttpError(409, 'conflict')
    await drizzle(db).update(site).set(data).where(eq(site.id, 1))
    return json(data)
  }
  if (resource !== 'posts') throw new HttpError(404, 'missing')
  if (!id) {
    if (method === 'GET')
      return json(
        (
          await db
            .prepare(metadata + ' ' + joins + ' order by d.updated_at desc')
            .all<EntrySummary>()
        ).results
      )
    if (method === 'PUT') return save(await request.json())
  }
  z.uuid().parse(id)
  if (method === 'GET') {
    if (action === 'history')
      return json(
        (
          await db
            .prepare(
              'select id,title,version,created_at from content_revisions where translation_id=? order by version desc'
            )
            .bind(id)
            .all()
        ).results
      )
    if (action) {
      const snapshot = await db
        .prepare(
          'select title,description,tags,markdown from content_revisions where id=? and translation_id=?'
        )
        .bind(z.uuid().parse(action), id)
        .first()
      if (!snapshot) throw new HttpError(404, 'missing')
      return json(snapshot)
    }
    return json(await readDraft(id))
  }
  if (method === 'POST') {
    if (action === 'publish') return publishDraft(id, await request.json())
    if (action === 'withdraw')
      await db
        .prepare(
          'update content_translations set current_revision=null,path=null,published_at=null where id=?'
        )
        .bind(id)
        .run()
    else if (action === 'trash' || action === 'restore')
      await db
        .prepare('update content_translations set trashed_at=? where id=?')
        .bind(action === 'trash' ? Date.now() : null, id)
        .run()
    else throw new HttpError(404, 'missing')
    return json({})
  }
  throw new HttpError(405, 'method')
}

const listing = `select t.id,t.content_id,t.locale,t.path,t.published_at,c.kind,r.title,r.tags,r.description`
const published = `from content_translations t join contents c on c.id=t.content_id
  join content_revisions r on r.id=t.current_revision`
const visible = 't.trashed_at is null and t.published_at<=?'
export async function listPublic(lang: Locale) {
  return (
    await env.DB.prepare(
      listing +
        `,(select ref.media_id from media_references ref where ref.revision_id=r.id limit 1) as cover ` +
        published +
        ' where ' +
        visible +
        " and t.visibility='public' and t.locale=? order by t.published_at desc"
    )
      .bind(Date.now(), lang)
      .all<PublicItem>()
  ).results
}
export async function searchPublic(lang: Locale) {
  return (
    await env.DB.prepare(
      listing +
        ',r.markdown as body ' +
        published +
        ' where ' +
        visible +
        " and t.visibility='public' and t.locale=? order by t.published_at desc"
    )
      .bind(Date.now(), lang)
      .all()
  ).results
}
export async function readPublic(path: string) {
  return env.DB.prepare(
    listing +
      ',h.html,t.visibility ' +
      published +
      ' join content_renders h on h.id=r.id where ' +
      visible +
      " and t.visibility in ('public','unlisted') and t.path=?"
  )
    .bind(Date.now(), path)
    .first<PublicItem & { html: string; visibility: string }>()
}
export async function articleLinks(lang: Locale, id: string) {
  return (
    await env.DB.prepare(
      listing +
        ' ' +
        published +
        ' where ' +
        visible +
        " and t.visibility='public' and ((t.locale=? and c.kind='page') or t.content_id=?)"
    )
      .bind(Date.now(), lang, id)
      .all<PublicItem>()
  ).results
}
