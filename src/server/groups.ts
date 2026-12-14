import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { HttpError, json } from './auth'
import { discoverable, listing, published } from './content'
import { type Locale, type PublicItem, draft, locale } from '../shared/content'

const tags = `json_each(replace(replace(json_array(d.tags),'，',','),',','","'))`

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
    const lang = locale.nullable().parse(url.searchParams.get('locale'))
    if (url.searchParams.has('directory')) {
      const kind = z
        .enum(['tags', 'series'])
        .parse(url.searchParams.get('directory'))
      const fields = kind === 'tags' ? 'trim(j.value)' : 'j.name'
      const join =
        kind === 'tags'
          ? `join content_drafts d on d.id=t.id, ${tags} j`
          : 'join series j on j.translation_id=t.id'
      return json(
        (
          await db
            .prepare(`select t.locale,${fields} as name,count(distinct t.id) as total from content_translations t ${join}
      where t.trashed_at is null and (? is null or t.locale=?) and ${fields}<>'' and instr(lower(${fields}),lower(?)) group by t.locale,${fields} order by name,t.locale limit 21 offset ?`)
            .bind(lang, lang, q, offset)
            .all()
        ).results
      )
    }
    const members = url.searchParams.has('members')
    const series = z
      .string()
      .max(100)
      .parse(
        url.searchParams.get('members') ?? url.searchParams.get('exclude') ?? ''
      )
    const filter = !lang
      ? "instr(lower(d.title||' '||d.tags||' '||coalesce(s.name,'')),lower(?))"
      : `t.locale=? and c.kind='post' and ${members ? 's.name=?' : '(s.name is null or s.name<>?)'} and instr(lower(d.title),lower(?))`
    const order = !lang
      ? 's.name desc,t.locale,s.position'
      : members
        ? 's.position'
        : 's.name is not null,d.updated_at desc'
    return json(
      (
        await db
          .prepare(`select t.id,t.locale,t.visibility,t.path,t.published_at,c.kind,d.title,d.tags,d.version,s.name,s.position
 from content_drafts d join content_translations t on t.id=d.id join contents c on c.id=t.content_id
 left join series s on s.translation_id=t.id where t.trashed_at is null and ${filter}
 order by ${order},t.id limit 21 offset ?`)
          .bind(...(lang ? [lang, series] : []), q, offset)
          .all()
      ).results
    )
  }
  if (request.method === 'PATCH') {
    const input = z
      .object({
        kind: z.enum(['tags', 'series']),
        locale,
        name: z.string().trim().min(1).max(400),
        replacement: z.string().trim().max(400),
      })
      .parse(await request.json())
    const { name, replacement } = input
    const active =
      'select id from content_translations where locale=? and trashed_at is null'
    if (input.kind === 'series') {
      if (replacement.length > 100) throw new HttpError(400, 'invalid')
      const update = replacement
        ? 'update series set name=?'
        : 'delete from series'
      await db
        .prepare(`${update} where name=? and translation_id in (${active})`)
        .bind(...(replacement ? [replacement] : []), name, input.locale)
        .run()
    } else {
      if (/[,，]/.test(replacement)) throw new HttpError(400, 'invalid')
      // 同一批次按当前草稿重算，保留并发正文编辑。长度超限时整批回滚。
      try {
        await db
          .prepare(`with changes as materialized (
        select d.id,coalesce((select group_concat(label,',') from
        (select distinct case when trim(value)=?1 then ?2 else trim(value) end as label from ${tags}) where label<>''),'') as result
        from content_drafts d where d.id in (${active}) and exists(select 1 from ${tags} where trim(value)=?1)
      ) update content_drafts set tags=case when length(result)<=400 then result end,version=version+1,updated_at=? from changes where content_drafts.id=changes.id`)
          .bind(name, replacement, input.locale, Date.now())
          .run()
      } catch (e) {
        if (String(e).includes('NOT NULL constraint'))
          throw new HttpError(400, 'invalid')
        throw e
      }
    }
    return json({})
  }
  if (request.method !== 'PUT') throw new HttpError(405, 'method')
  const data = z
    .object({
      id: z.uuid(),
      version: z.number().int().positive(),
      position: z.number().int().min(0).max(999999).optional(),
    })
    .and(
      z.union([
        z.object({
          tags: draft.shape.tags,
          name: z.string().trim().max(100).optional(),
        }),
        z.object({
          expected_name: z.string().max(100),
          name: z.string().trim().max(100),
        }),
      ])
    )
    .parse(await request.json())
  // 版本匹配后再改合集和草稿，排序不会触发重新发布。
  const allowed = `select d.id from content_drafts d join content_translations t on d.id=t.id join contents c on c.id=t.content_id where d.id=? and d.version=? and t.trashed_at is null and (?='' or c.kind='post')`
  const args = [data.id, data.version, data.name ?? '']
  const guard =
    'tags' in data
      ? allowed
      : allowed +
        " and coalesce((select name from series where translation_id=t.id),'')=?"
  const guarded = 'tags' in data ? args : [...args, data.expected_name]
  // 未指定顺序时，在同语言的合集末尾追加。查询与写入在同一事务内完成。
  const statements = [db.prepare(guard).bind(...guarded)]
  if (data.name !== undefined)
    statements.push(
      data.name
        ? db
            .prepare(`insert or replace into series(translation_id,name,position)
        select id,?,coalesce(?,(select min(coalesce(max(s.position),0)+1,999999)
          from series s join content_translations p on p.id=s.translation_id
          where s.name=? and p.locale=(select locale from content_translations where id=?) and p.trashed_at is null))
        from (${guard}) returning position`)
            .bind(
              data.name,
              data.position ?? null,
              data.name,
              data.id,
              ...guarded
            )
        : db
            .prepare(
              'delete from series where translation_id in (' + guard + ')'
            )
            .bind(...guarded)
    )
  if ('tags' in data)
    statements.push(
      db
        .prepare(
          `update content_drafts set tags=?,version=version+1,updated_at=? where id in (${guard}) and tags<>?`
        )
        .bind(data.tags, Date.now(), ...guarded, data.tags)
    )
  const [found, changed] = await db.batch<{ position?: number }>(statements)
  if (!found.results.length) throw new HttpError(409, 'conflict')
  return json({
    series_name: data.name || null,
    position: changed.results[0]?.position ?? null,
  })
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
  if (Buffer.from(name).toString('hex') !== key)
    return { posts: [], more: false }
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
