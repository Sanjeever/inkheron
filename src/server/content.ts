import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import { and, eq, sql } from 'drizzle-orm'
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
  type Article,
} from '../shared/content'
import { render, excerptText } from '../shared/markdown'
import { HttpError, json } from './auth'
import { site } from './schema'
import { siteQuery, profileColumns, decodeSite, type SiteRow } from './site'
import { cachedObject } from './cache'
import { setResponseHeader } from '@tanstack/react-start/server'

export function readSite() {
  return env.DB.prepare('select ' + profileColumns + ' from site').first<
    Omit<SiteInfo, 'navigation'>
  >()
}
// 旧密码文章对读者不可见，在管理端按私密内容展示和筛选。
const adminVisibility =
  "case t.visibility when 'password' then 'private' else t.visibility end"
const metadata = `select t.id,t.content_id,t.locale,c.kind,t.path,t.published_at,${adminVisibility} as visibility,t.trashed_at,
  case d.draft_visibility when 'password' then 'private' else d.draft_visibility end as draft_visibility,
  d.draft_password_listed,d.draft_publish_at,
  d.title,d.slug,d.description,d.tags,d.version,d.updated_at,r.version as published_version,
  exists(select 1 from content_translations sibling where sibling.content_id=t.content_id and sibling.id<>t.id) as translated`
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
            'insert into content_drafts(id,version,title,slug,description,tags,markdown,draft_visibility,draft_password_listed,draft_publish_at,updated_at) values(?,1,?,?,?,?,?,?,1,?,?)'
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
export function purgeStatements(target: string, ...params: string[]) {
  const db = env.DB
  const match = `in (${target})`
  return [
    ...['path_history', 'content_revisions', 'content_drafts'].map(table =>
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
  if (resource === 'settings' && id === 'pages' && method === 'GET') {
    return json(
      (
        await db
          .prepare(`select t.id,t.locale,coalesce(r.title,d.title) as title ${joins}
    where c.kind='page' and t.trashed_at is null order by title collate nocase,t.id`)
          .all()
      ).results
    )
  }
  if (resource === 'settings' && method === 'PUT') {
    const data = siteInfo
      .partial({
        show_attribution: true,
        avatar_id: true,
        bio: true,
        footer: true,
        navigation: true,
      })
      .parse(await request.json())
    const hasImage = (id: string | null | undefined) =>
      id ? sql`exists(select 1 from media where id=${id})` : undefined
    const saved = await drizzle(db)
      .update(site)
      .set(data)
      .where(
        and(
          eq(site.locale, data.locale),
          hasImage(data.logo_id),
          hasImage(data.avatar_id)
        )
      )
      .returning({
        name: site.name,
        author: site.author,
        locale: site.locale,
        timezone: site.timezone,
        logo_id: site.logo_id,
        avatar_id: site.avatar_id,
        bio: site.bio,
        footer: site.footer,
        show_attribution: site.show_attribution,
        navigation: site.navigation,
      })
    if (!saved.length) throw new HttpError(409, 'conflict')
    return json(saved[0])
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
        .enum(['post', 'page', 'trash'])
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
                    : `${adminVisibility}=? and t.path is not null`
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

const item = `select t.id,t.content_id,t.locale,t.path,t.published_at,t.visibility,c.kind,r.title`
export const listing = `${item},r.tags`
export const published = `from content_translations t join contents c on c.id=t.content_id
  join content_revisions r on r.id=t.current_revision`
const visible = 't.trashed_at is null and t.published_at<=?'
export const discoverable =
  visible + " and t.visibility='public' and t.locale=?"
const listed = "t.visibility='public'"
const listedPosts = `${visible} and ${listed} and t.locale=? and c.kind='post'`
export async function feedPosts(lang: Locale) {
  return (
    await env.DB.prepare(`select t.path,t.published_at,r.title,r.description ${published}
      where ${discoverable} and c.kind='post' order by t.published_at desc,t.id desc limit 5`)
      .bind(Date.now(), lang)
      .all<Pick<Article, 'path' | 'published_at' | 'title' | 'description'>>()
  ).results
}
export async function listPosts(lang: Locale, limit: number, before?: string) {
  const cursor = before?.split('.')
  const params = cursor ? [Number(cursor[0]), cursor[1]] : []
  return (
    await env.DB.prepare(
      `${listing},r.description ${published} where ${listedPosts} ` +
        (cursor ? 'and (t.published_at,t.id)<(?,?) ' : '') +
        'order by t.published_at desc,t.id desc limit ?'
    )
      .bind(Date.now(), lang, ...params, limit)
      .all<PublicItem & { description: string }>()
  ).results
}
export async function archivePosts(lang: Locale) {
  // 归档只读标题，避免为每篇文章读取存放 Markdown 的修订数据页。
  const rows = await env.DB.prepare(
    `select t.path, t.published_at, r.title
     from content_translations t join contents c on c.id=t.content_id
     join content_revisions r indexed by archive_title on r.id=t.current_revision
     where ${listedPosts}
     order by t.published_at desc,t.id desc`
  )
    .bind(Date.now(), lang)
    .all<Pick<PublicItem, 'path' | 'published_at' | 'title'>>()
  return rows.results
}
// 按相反方向查找上一页之前的游标。相同时间发布的文章仍按 ID 排序。
export async function previousCursor(lang: Locale, before: string) {
  const [time, id] = before.split('.')
  const row = await env.DB.prepare(`select t.published_at,t.id ${published}
    where ${listedPosts} and (t.published_at,t.id)>=(?,?)
    order by t.published_at,t.id limit 1 offset 15`)
    .bind(Date.now(), lang, Number(time), id)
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
  // 长词从 FTS 命中定位当前译本。短词直接按主键读取可见修订，避免逐篇扫描 FTS 虚表。
  const indexed = Array.from(query).length >= 3
  const source = indexed
    ? `publication_search s cross join content_translations t
       indexed by current_revision_lookup on t.current_revision=s.revision_id`
    : 'content_translations t join content_revisions s on s.id=t.current_revision'
  const match = indexed
    ? 'publication_search match ?'
    : "instr(lower(s.title||' '||s.tags||' '||s.description||' '||s.markdown),lower(?))>0"
  const term = indexed ? '"' + query.replaceAll('"', '""') + '"' : query
  const sql = `select t.id,t.path,s.title,
    case when instr(lower(s.markdown),lower(?1))>0
      then substr(s.markdown,max(1,instr(lower(s.markdown),lower(?1))-120),384)
      else substr(s.tags||' '||s.description,1,150) end as excerpt
    from ${source}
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
// 先找独立页面，再按内容与语言定位译本。外层查询负责关联当前修订。
const pageLinks = (language: string) => `select t.id from contents c
  cross join content_translations t indexed by translation_language on t.content_id=c.id
  where c.kind='page' and ${visible} and ${listed} and t.locale=${language}`

type ReaderRow = SiteRow & Pick<ReaderSite, 'has_translation' | 'has_tags'>
function readerSite(now: number, lang: Locale | null, path: string | null) {
  return env.DB.prepare(`with settings as (
    select *,coalesce(?1,(select locale from content_translations where path=?2),locale) as lang
    from (${siteQuery})
  ), live as not materialized (
    select id,current_revision,locale,visibility from content_translations t
    where current_revision is not null and trashed_at is null and ${listed} and published_at<=?3
  )
  select ${profileColumns},
    (select json_group_array(json(n.value)) from json_each(s.navigation) n
      where n.value->>'$.page_id' is null or exists(
        select 1 from live l where l.id=n.value->>'$.page_id' and l.locale=s.lang
      )) as navigation,
    exists(select 1 from live l join revision_tags g on g.revision_id=l.current_revision where l.locale=s.lang and l.visibility='public') as has_tags,
    exists(select 1 from live l where l.locale=case s.lang when 'en' then 'zh-CN' else 'en' end) as has_translation
  from settings s`).bind(lang, path, now)
}

export async function readReaderSite(lang: Locale | null) {
  const row = await readerSite(Date.now(), lang, null).first<ReaderRow>()
  return row && decodeSite(row)
}

export async function readPublic(path: string, origin: string) {
  const db = env.DB
  const now = Date.now()
  // 站点、可见性和导航共用一次 D1 请求，读取同一发布快照。
  const [settings, current, links] = await db.batch([
    readerSite(now, null, path),
    db
      .prepare(`${item},r.tags,r.description,r.id as revision_id,r.created_at as modified_at,
        (select media_id from media_references where revision_id=r.id limit 1) as cover
        ${published}
      where ${visible} and t.visibility in ('public','unlisted') and t.path=?`)
      .bind(now, path),
    db
      .prepare(`with target as (select content_id,locale from content_translations where path=?),
        pages as (${pageLinks('(select locale from target)')})
      ${listing} ${published} where t.id in (select id from pages)
      or (${visible} and t.visibility='public' and t.content_id=(select content_id from target))
      order by r.title collate nocase,t.id`)
      .bind(path, now, now),
  ])
  const row = settings.results[0] as ReaderRow | undefined
  const site = row && decodeSite(row)
  const meta = current.results[0] as
    | (Article & {
        revision_id: string
        modified_at: number
      })
    | undefined
  if (!site) return null
  if (!meta) {
    const alias = await db
      .prepare(`select t.path from path_history a join content_translations t on a.translation_id=t.id where a.path=? and ${visible}
      and t.visibility in ('public','unlisted') and t.current_revision is not null`)
      .bind(path, now)
      .first<{ path: string }>()
    return { site, article: null, items: [], redirect: alias?.path }
  }
  const { revision_id, ...article } = meta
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
  return {
    site,
    items: links.results as PublicItem[],
    article: {
      ...article,
      html: await result.response.text(),
    },
  }
}
export async function articleLinks(lang: Locale) {
  return (
    await env.DB.prepare(
      `${listing} ${published} where t.id in (${pageLinks('?')}) order by r.title collate nocase,t.id`
    )
      .bind(Date.now(), lang)
      .all<PublicItem>()
  ).results
}
