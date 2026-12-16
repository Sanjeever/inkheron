import { env } from 'cloudflare:workers'
import { z } from 'zod'
import type { ReaderSite, Locale, PublicItem, Article } from '../shared/content'
import { excerptText } from '../shared/markdown'
import { HttpError } from './http'
import { siteQuery, profileColumns, decodeSite, type SiteRow } from './site'
import { cachedObject } from './cache'
import { setResponseHeader } from '@tanstack/react-start/server'

const item = `select t.id,t.content_id,t.locale,t.path,t.published_at,t.visibility,c.kind,r.title`
export const listing = `${item},r.tags`
export const published = `from content_translations t join contents c on c.id=t.content_id
  join content_revisions r on r.id=t.current_revision`
const visible = 't.trashed_at is null and t.published_at<=?'
const listed = "t.visibility='public'"
export const discoverable = `${visible} and ${listed} and t.locale=?`
const listedPosts = `${discoverable} and c.kind='post'`
export async function feedPosts(lang: Locale) {
  return (
    await env.DB.prepare(`select t.path,t.published_at,r.title,r.description ${published}
      where ${listedPosts} order by t.published_at desc,t.id desc limit 5`)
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
    where ${match} and ${discoverable}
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
