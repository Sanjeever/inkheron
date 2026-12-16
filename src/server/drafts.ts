import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { draft, type Entry, type EntrySummary } from '../shared/content'
import { HttpError, json } from './http'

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
export async function readDraft(id: string) {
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

export async function menuPages() {
  return json(
    (
      await env.DB.prepare(`select t.id,t.locale,coalesce(r.title,d.title) as title ${joins}
    where c.kind='page' and t.trashed_at is null order by title collate nocase,t.id`).all()
    ).results
  )
}

export async function listDrafts(params: URLSearchParams) {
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
      await env.DB.prepare(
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
