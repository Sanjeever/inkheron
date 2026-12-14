import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { HttpError, json } from './auth'
import { discoverable, listing, published } from './content'
import { type Locale, type PublicItem, draft } from '../shared/content'

export async function manageGroups(request: Request, url: URL) {
  const db = env.DB
  if (request.method === 'GET') {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(1000000)
      .parse(url.searchParams.get('offset'))
    const q = z
      .string()
      .max(220)
      .parse(url.searchParams.get('q') ?? '')
    return json(
      (
        await db
          .prepare(`select t.id,t.locale,c.kind,d.title,d.tags,d.version,s.name,s.position
 from content_drafts d join content_translations t on t.id=d.id join contents c on c.id=t.content_id
 left join series s on s.translation_id=t.id where t.trashed_at is null and instr(lower(d.title||' '||d.tags||' '||coalesce(s.name,'')),lower(?))
 order by s.name desc,t.locale,s.position,t.id limit 21 offset ?`)
          .bind(q, offset)
          .all()
      ).results
    )
  }
  if (request.method !== 'PUT') throw new HttpError(405, 'method')
  const data = z
    .object({
      id: z.uuid(),
      version: z.number().int().positive(),
      tags: draft.shape.tags,
      name: z.string().trim().max(100),
      position: z.number().int().min(0).max(999999),
    })
    .parse(await request.json())
  // 版本匹配后再改合集和草稿，排序不会触发重新发布。
  const allowed = `select d.id from content_drafts d join content_translations t on d.id=t.id join contents c on c.id=t.content_id where d.id=? and d.version=? and t.trashed_at is null and (?='' or c.kind='post')`
  const args = [data.id, data.version, data.name]
  const [found] = await db.batch([
    db.prepare(allowed).bind(...args),
    db
      .prepare('delete from series where translation_id in (' + allowed + ')')
      .bind(...args),
    db
      .prepare(`insert into series select id,?,? from (${allowed}) where ?<>''`)
      .bind(data.name, data.position, ...args, data.name),
    db
      .prepare(
        `update content_drafts set tags=?,version=version+1,updated_at=? where id in (${allowed}) and tags<>?`
      )
      .bind(data.tags, Date.now(), ...args, data.tags),
  ])
  if (!found.results.length) throw new HttpError(409, 'conflict')
  return json({})
}
export async function groups(
  lang: Locale,
  kind: string,
  key: string | undefined,
  page: number
) {
  const source =
    kind === 'tags'
      ? 'revision_tags g on g.revision_id=r.id'
      : 'series g on g.translation_id=t.id'
  const from = published + ' join ' + source + ' where ' + discoverable
  const params = [Date.now(), lang]
  if (!key) {
    const rows = await env.DB.prepare(
      'select g.name,count(*) as total ' +
        from +
        ' group by g.name order by g.name limit 16 offset ?'
    )
      .bind(...params, page * 15)
      .all<{ name: string; total: number }>()
    return {
      entries: rows.results.slice(0, 15),
      more: rows.results.length > 15,
    }
  }
  const name = Buffer.from(key, 'hex').toString()
  const order =
    kind === 'series' ? 'g.position,t.id' : 't.published_at desc,t.id'
  const rows = await env.DB.prepare(
    listing +
      ' ' +
      from +
      ' and g.name=? order by ' +
      order +
      ' limit 16 offset ?'
  )
    .bind(...params, name, page * 15)
    .all<PublicItem>()
  return {
    name,
    posts: rows.results.slice(0, 15),
    more: rows.results.length > 15,
  }
}
export async function adjacent(lang: Locale, id: string, name: string) {
  const [previous, next] = await env.DB.batch(
    ['<', '>'].map(op => {
      const dir = op === '<' ? 'desc' : 'asc'
      return env.DB.prepare(`select t.path,r.title ${published} join series g on g.translation_id=t.id where ${discoverable} and g.name=?
 and (g.position,t.id) ${op} ((select position from series where translation_id=?),?)
 order by g.position ${dir},t.id ${dir} limit 1`).bind(
        Date.now(),
        lang,
        name,
        id,
        id
      )
    })
  )
  return [previous, next].map(
    r => r.results[0] as { path: string; title: string } | undefined
  )
}
