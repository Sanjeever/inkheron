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
  type ReaderSite,
  type Locale,
  type PublicItem,
} from '../shared/content'
import { render, excerptText } from '../shared/markdown'
import { HttpError, json } from './auth'
import { site } from './schema'
import { cachedObject } from './cache'
import { approvedComments } from './comments'
import type { CommentRow } from '../shared/comments'
import { sample } from './traffic'
import { getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { grantSql, passwordDigest, readerDigest } from './reader'

const publicSite =
  'select name,author,locale,timezone,layout,post_pattern,extensions from site'
export function readSite() {
  return env.DB.prepare(publicSite).first<SiteInfo>()
}
const metadata = `select t.id,t.content_id,t.locale,c.kind,t.path,t.published_at,t.visibility,t.trashed_at,t.comments_open,d.draft_visibility,d.draft_publish_at,
  d.title,d.slug,d.description,d.tags,d.version,d.updated_at,r.version as published_version,
  exists(select 1 from content_translations sibling where sibling.content_id=t.content_id and sibling.id<>t.id) as translated`
const joins = `from content_translations t join contents c on t.content_id=c.id
  join content_drafts d on d.id=t.id left join content_revisions r on t.current_revision=r.id`
async function readDraft(id: string) {
  const item = await env.DB.prepare(
    metadata +
      ',d.markdown,s.name as series_name,s.position ' +
      joins +
      ' left join series s on s.translation_id=t.id where t.id=?'
  )
    .bind(id)
    .first<Entry>()
  if (!item) throw new HttpError(404, 'missing')
  return item
}
export async function save(
  input: unknown,
  source?: { key: string; original_path: string | null }
) {
  const d = draft.parse(input)
  const db = env.DB
  const now = Date.now()
  const params = [
    d.title,
    d.slug,
    d.description,
    d.tags,
    d.markdown,
    d.draft_visibility,
    d.draft_publish_at,
    now,
  ]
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
            'insert into content_translations(id,content_id,locale,import_key) select ?,id,?,? from contents where id=? and kind=?'
          )
          .bind(d.id, d.locale, source?.key ?? null, d.content_id, d.kind),
        db
          .prepare(
            'insert into content_drafts(id,version,title,slug,description,tags,markdown,draft_visibility,draft_publish_at,updated_at) values(?,1,?,?,?,?,?,?,?,?)'
          )
          .bind(d.id, ...params),
        ...(source?.original_path
          ? [
              db
                .prepare(`insert into path_history(path,translation_id)
          values (?,case when not exists(select 1 from content_translations where path=?) then ? end)`)
                .bind(source.original_path, source.original_path, d.id),
            ]
          : []),
      ])
    } catch (e) {
      if (String(e).includes('constraint')) throw new HttpError(409, 'conflict')
      throw e
    }
  } else {
    const result = await db
      .prepare(`update content_drafts set title=?,slug=?,description=?,tags=?,markdown=?,draft_visibility=?,draft_publish_at=?,updated_at=?,version=version+1
      where id=? and version=? and exists(select 1 from content_translations t join contents c on t.content_id=c.id
      where t.id=? and t.trashed_at is null and t.content_id=? and t.locale=? and c.kind=?)`)
      .bind(...params, d.id, d.version, d.id, d.content_id, d.locale, d.kind)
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
  const now = Date.now()
  const publishedAt =
    options.published_at ??
    d.draft_publish_at ??
    (d.published_at && d.published_at <= now ? d.published_at : now)
  const path =
    info &&
    pathFor(d, info.locale, info.post_pattern, publishedAt, info.timezone)
  if (!path || (!d.title.trim() && d.kind !== 'note') || !d.markdown.trim())
    throw new HttpError(422, 'incomplete')
  const rid = crypto.randomUUID()
  const protectedPost = options.visibility === 'password'
  const key = protectedPost ? options.reader_key : undefined
  if (protectedPost && !key && d.visibility !== 'password')
    throw new HttpError(422, 'reader_required')
  const keep = protectedPost && !key ? 1 : 0
  if (d.published_at && d.published_at <= now && publishedAt > now)
    throw new HttpError(409, 'scheduled')
  const existing = await db
    .prepare(
      'select id from content_revisions where translation_id=? and version=?'
    )
    .bind(id, d.version)
    .first<{ id: string }>()
  const activate = db
    .prepare(`update content_translations set current_revision=?,path=?,published_at=?,visibility=?,
    reader_salt=case when ? then reader_salt else ? end,
    reader_digest=case when ? then reader_digest else ? end
    where id=? and trashed_at is null and (?=0 or reader_digest is not null)
    and exists(select 1 from content_drafts where id=? and version=?)`)
    .bind(
      existing?.id ?? rid,
      path,
      publishedAt,
      options.visibility,
      keep,
      key?.salt ?? null,
      keep,
      key ? passwordDigest(key.proof) : null,
      id,
      keep,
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
export function purgeStatements(target: string, ...params: string[]) {
  const db = env.DB
  const match = `in (${target})`
  return [
    ...[
      'path_history',
      'reader_grants',
      'content_revisions',
      'content_drafts',
    ].map(table =>
      db
        .prepare(
          `delete from ${table} where ${table === 'content_drafts' ? 'id' : 'translation_id'} ${match}`
        )
        .bind(...params)
    ),
    db
      .prepare(`delete from content_translations where id ${match}`)
      .bind(...params),
    db.prepare(
      'delete from contents where not exists(select 1 from content_translations where content_id=contents.id)'
    ),
  ]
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
    if (method === 'GET') {
      const params = new URL(request.url).searchParams
      const q = z
        .string()
        .max(220)
        .parse(params.get('q') ?? '')
      const category = z
        .enum(['post', 'note', 'page', 'trash'])
        .nullable()
        .parse(params.get('kind'))
      const filter = z
        .enum([
          'all',
          'draft',
          'edited',
          'published',
          'scheduled',
          'private',
          'password',
          'unlisted',
          'public',
          'en',
          'zh-CN',
        ])
        .parse(params.get('filter') ?? 'all')
      const where =
        category === 'trash'
          ? 't.trashed_at is not null'
          : category
            ? 't.trashed_at is null and c.kind=?'
            : '1'
      const condition =
        filter === 'all'
          ? '1'
          : filter === 'draft'
            ? 't.path is null'
            : filter === 'edited'
              ? 'r.version<>d.version'
              : filter === 'published'
                ? 't.published_at<=?'
                : filter === 'scheduled'
                  ? 't.published_at>?'
                  : filter === 'en' || filter === 'zh-CN'
                    ? 't.locale=?'
                    : 't.visibility=? and t.path is not null'
      const order =
        params.get('sort') === 'title'
          ? 'd.title collate nocase'
          : params.get('sort') === 'published'
            ? 't.published_at desc'
            : 'd.updated_at desc'
      const offset = z.coerce
        .number()
        .int()
        .min(0)
        .max(1000000)
        .parse(params.get('offset'))
      return json(
        (
          await db
            .prepare(
              metadata +
                ' ' +
                joins +
                ` where ${where} and ${condition} ${q ? "and instr(lower(d.title||' '||d.tags||' '||d.slug),lower(?))" : ''} order by ${order},t.id limit 21 offset ?`
            )
            .bind(
              ...(category && category !== 'trash' ? [category] : []),
              ...(condition.includes('?')
                ? [condition.startsWith('t.published_at') ? Date.now() : filter]
                : []),
              ...(q ? [q] : []),
              offset
            )
            .all<EntrySummary>()
        ).results
      )
    }
    if (method === 'PUT') return save(await request.json())
  }
  if (id === 'batch' && method === 'POST') {
    const { ids, action } = z
      .object({
        ids: z.array(z.uuid()).min(1).max(20),
        action: z.enum(['trash', 'restore', 'purge']),
      })
      .parse(await request.json())
    const target = 'select value from json_each(?)'
    const keys = JSON.stringify(ids)
    if (action !== 'purge') {
      await db
        .prepare(
          `update content_translations set trashed_at=? where id in (${target})`
        )
        .bind(action === 'trash' ? Date.now() : null, keys)
        .run()
    } else {
      await db.batch(
        purgeStatements(
          `select id from content_translations where trashed_at is not null and id in (${target})`,
          keys
        )
      )
    }
    return json({})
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

export const listing = `select t.id,t.content_id,t.locale,t.path,t.published_at,c.kind,r.title,r.tags,r.description`
export const published = `from content_translations t join contents c on c.id=t.content_id
  join content_revisions r on r.id=t.current_revision`
const visible = 't.trashed_at is null and t.published_at<=?'
export const discoverable =
  visible + " and t.visibility='public' and t.locale=?"
export async function listPublic(
  lang: Locale,
  kind: 'post' | 'note',
  limit: number,
  before?: string
) {
  const cursor = before?.split('.')
  const params = cursor ? [Number(cursor[0]), cursor[1]] : []
  return (
    await env.DB.prepare(
      listing +
        `,(select ref.media_id from media_references ref where ref.revision_id=r.id limit 1) as cover ` +
        published +
        ' where ' +
        visible +
        " and t.visibility='public' and t.locale=? and c.kind=? " +
        (cursor ? 'and (t.published_at,t.id)<(?,?) ' : '') +
        'order by t.published_at desc,t.id desc limit ?'
    )
      .bind(Date.now(), lang, kind, ...params, limit)
      .all<PublicItem>()
  ).results
}
// 按相反方向查找上一页之前的游标。相同时间发布的文章仍按 ID 排序。
export async function previousCursor(
  lang: Locale,
  kind: 'post' | 'note',
  before: string
) {
  const [time, id] = before.split('.')
  const row = await env.DB.prepare(`select t.published_at,t.id ${published}
    where ${discoverable} and c.kind=? and (t.published_at,t.id)>=(?,?)
    order by t.published_at,t.id limit 1 offset 15`)
    .bind(Date.now(), lang, kind, Number(time), id)
    .first<{ published_at: number; id: string }>()
  return row ? row.published_at + '.' + row.id : undefined
}
export async function sitemapPaths(part: number, base: Locale) {
  const source = `with live as (
    select id,current_revision,path,case when locale=?1 then '' else '/'||locale end as root
    from content_translations where trashed_at is null and visibility='public' and current_revision is not null and published_at<=?2
  ), urls as (
    select path from live
    union all select distinct l.root||'/tags/'||lower(hex(g.name)) from live l join revision_tags g on g.revision_id=l.current_revision
    union all select distinct l.root||'/series/'||lower(hex(s.name)) from live l join series s on s.translation_id=l.id
  )`
  const size = 5000
  const rows = await env.DB.prepare(
    source +
      ' select path,count(*) over() as total from urls order by path limit ?3 offset ?4'
  )
    .bind(base, Date.now(), size, Math.max(0, part - 1) * size)
    .all<{ path: string; total: number }>()
  const parts = Math.ceil((rows.results[0]?.total ?? 0) / size)
  if (part > 0 && !rows.results.length) throw new HttpError(404, 'missing')
  return { paths: rows.results.map(r => r.path), parts }
}
export async function searchPublic(lang: Locale, raw: string) {
  const query = z
    .string()
    .trim()
    .max(96)
    .regex(/^[^\0]*$/)
    .parse(raw)
  if (!query) return []
  // trigram 至少需要三个字符。短词在当前语言的已发布文本中精确查找。
  const indexed = Array.from(query).length >= 3
  const match = indexed
    ? 'publication_search match ?'
    : "instr(lower(s.title||' '||s.tags||' '||s.description||' '||s.markdown),lower(?))>0"
  const term = indexed ? '"' + query.replaceAll('"', '""') + '"' : query
  const sql = `select t.id,t.path,s.title,
    case when instr(lower(s.markdown),lower(?1))>0
      then substr(s.markdown,max(1,instr(lower(s.markdown),lower(?1))-120),384)
      else substr(s.tags||' '||s.description,1,150) end as excerpt
    from publication_search s join content_translations t on t.current_revision=s.revision_id
    where ${match} and ${visible} and t.locale=? and t.visibility='public'
    order by (instr(lower(s.title),lower(?1))>0) desc,t.published_at desc limit 20`
  const result = await env.DB.prepare(sql)
    .bind(query, term, Date.now(), lang)
    .all<{ id: string; path: string; title: string; excerpt: string }>()
  const needle = query.toLowerCase()
  return result.results.map(row => {
    // 截取的片段可能从代码块中间开始，优先从匹配段落起点解析 Markdown。
    const at = row.excerpt.toLowerCase().indexOf(needle)
    const start = at > 1 ? row.excerpt.lastIndexOf('\n\n', at - 2) : -1
    const end = at >= 0 ? row.excerpt.indexOf('\n\n', at + needle.length) : -1
    const source = row.excerpt.slice(
      start < 0 ? 0 : start + 2,
      end < 0 ? undefined : end
    )
    return { ...row, excerpt: excerptText(source, query) }
  })
}
const pageLinks = (
  language: string
) => `select t.id ${published} where ${visible}
  and t.visibility='public' and t.locale=${language} and c.kind='page' order by t.id limit 24`

function readerSite(now: number, lang: Locale | null, path: string | null) {
  return env.DB.prepare(`with settings as (
    select *,coalesce(?1,(select locale from content_translations where path=?2),locale) as lang
    from (${publicSite})
  ), live as not materialized (
    select id,content_id,current_revision,locale from content_translations
    where current_revision is not null and trashed_at is null and visibility='public' and published_at<=?3
  )
  select name,author,locale,timezone,layout,post_pattern,extensions,
    exists(select 1 from live l join contents c on l.content_id=c.id where l.locale=s.lang and c.kind='note') as has_notes,
    exists(select 1 from live l join revision_tags g on g.revision_id=l.current_revision where l.locale=s.lang) as has_tags,
    exists(select 1 from live l join series g on g.translation_id=l.id where l.locale=s.lang) as has_series,
    exists(select 1 from live l where l.locale=case s.lang when 'en' then 'zh-CN' else 'en' end) as has_translation,
    extensions & (select coalesce(sum(distinct case kind when 'projects' then 1 when 'albums' then 2 when 'profile' then 4 end),0)
      from showcases where locale=s.lang and visible=1) as visible_extensions
  from settings s`).bind(lang, path, now)
}

export function readReaderSite(lang: Locale | null) {
  return readerSite(Date.now(), lang, null).first<ReaderSite>()
}

export async function readPublic(path: string, origin: string) {
  const db = env.DB
  const now = Date.now()
  // 站点、可见性和导航共用一次 D1 请求，读取同一发布快照。
  const [settings, current, links, comments] = await db.batch([
    readerSite(now, null, path),
    db
      .prepare(`${listing},(select name from series where translation_id=t.id and t.visibility='public') as series_name,r.id as revision_id,r.created_at as modified_at,t.visibility,t.reader_salt,
        (select media_id from media_references where revision_id=r.id limit 1) as cover,
        t.comments_open and t.visibility='public' and (select comments_enabled from site) as discussion,
        (select analytics from site) as analytics,
        ${grantSql} as allowed ${published}
      where ${visible} and t.visibility in ('public','unlisted','password') and t.path=?`)
      .bind(readerDigest(getRequest()), now, now, path),
    db
      .prepare(`with target as (select content_id,locale from content_translations where path=?),
        pages as (${pageLinks('(select locale from target)')})
      ${listing} ${published} where ${visible} and t.visibility='public'
      and (t.id in (select id from pages) or t.content_id=(select content_id from target))
      order by t.id`)
      .bind(path, now, now),
    approvedComments('path', path, now),
  ])
  const site = settings.results[0] as ReaderSite | undefined
  const meta = current.results[0] as
    | (PublicItem & {
        revision_id: string
        series_name: string | null
        visibility: string
        modified_at: number
        reader_salt: string | null
        allowed: number
        discussion: number
        analytics: number
      })
    | undefined
  if (!site) return null
  if (!meta) {
    const alias = await db
      .prepare(`select t.path from path_history a join content_translations t on a.translation_id=t.id where a.path=? and ${visible}
      and t.visibility in ('public','unlisted','password') and t.current_revision is not null`)
      .bind(path, now)
      .first<{ path: string }>()
    return { site, article: null, items: [], redirect: alias?.path }
  }
  const { revision_id, reader_salt, allowed, analytics, ...article } = meta
  if (article.visibility === 'password' && !allowed)
    return {
      site,
      article: null,
      items: [],
      locked: { salt: reader_salt!, lang: article.locale },
    }
  const result = await cachedObject(origin, 'render', revision_id, async () => {
    const row = await env.DB.prepare(
      'select html from content_renders where id=?'
    )
      .bind(revision_id)
      .first<{ html: string }>()
    if (!row) throw new HttpError(404, 'missing')
    return new Response(row.html)
  })
  setResponseHeader('Server-Timing', result.hit ? 'render_hit' : 'render_miss')
  if (analytics && article.visibility === 'public') {
    const request = getRequest()
    if (decodeURI(new URL(request.url).pathname) === article.path)
      await sample(request, article.id).catch(() =>
        console.error('Daily view aggregation failed')
      )
  }
  return {
    site,
    items: links.results as PublicItem[],
    article: {
      ...article,
      turnstile: article.discussion ? env.TURNSTILE_SITE_KEY : undefined,
      comments: article.discussion
        ? (comments.results as CommentRow[])
        : undefined,
      html: await result.response.text(),
    },
  }
}
export async function articleLinks(lang: Locale) {
  return (
    await env.DB.prepare(
      `${listing} ${published} where t.id in (${pageLinks('?')}) order by t.id`
    )
      .bind(Date.now(), lang)
      .all<PublicItem>()
  ).results
}
