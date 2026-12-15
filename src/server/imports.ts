import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { draft, pathFor, slugify } from '../shared/content'
import { readSite, save } from './content'
import { HttpError, json } from './auth'
const info = draft
  .pick({
    id: true,
    content_id: true,
    kind: true,
    locale: true,
    title: true,
    slug: true,
  })
  .extend({
    date: z.number().int().min(0).max(253402300799999).nullable(),
    original_path: z
      .string()
      .max(512)
      .regex(
        /^\/(?:(?:en|zh-CN|zh)\/)?posts\/[\p{L}\p{N}-]+(?:\/[\p{L}\p{N}-]+)*$/u
      )
      .nullable(),
  })
export async function importDrafts(request: Request) {
  if (!['POST', 'PUT'].includes(request.method))
    throw new HttpError(405, 'method')
  const input = await request.json()
  const preview = request.method === 'POST'
  const rows = preview
    ? info.array().min(1).max(100).parse(input)
    : [info.parse(input)]
  const site = await readSite()
  if (!site) throw new HttpError(404, 'missing')
  const checks = rows.map(row => {
    const slug = slugify(row.slug || row.title)
    const path = pathFor(
      { ...row, slug },
      site.locale,
      site.post_pattern,
      row.date ?? Date.now(),
      site.timezone
    )
    return { ...row, slug, path, key: [row.locale, row.kind, slug].join('/') }
  })
  const conflicts = (
    await env.DB.prepare(`select j.value->>'$.id' as id from json_each(?) j
 where j.value->>'$.path' is null or j.value->>'$.slug'='' or
 exists(select 1 from content_translations t where t.path in (j.value->>'$.path',j.value->>'$.original_path') or t.import_key=j.value->>'$.key')
 or exists(select 1 from path_history where path in (j.value->>'$.path',j.value->>'$.original_path'))
 or exists(select 1 from content_drafts d join content_translations t on t.id=d.id join contents c on c.id=t.content_id
 where c.kind=j.value->>'$.kind' and t.locale=j.value->>'$.locale' and (d.slug=j.value->>'$.slug' or (d.slug='' and d.title=j.value->>'$.title')))
 or exists(select 1 from contents c left join content_translations t on t.content_id=c.id where c.id=j.value->>'$.content_id' and (c.kind<>j.value->>'$.kind' or t.locale=j.value->>'$.locale'))`)
      .bind(JSON.stringify(checks))
      .all<{ id: string }>()
  ).results.map(row => row.id)
  if (preview) return json(conflicts)
  const entry = draft.parse(input)
  if (entry.version !== 0 || conflicts.length)
    throw new HttpError(409, 'conflict')
  return save(
    { ...entry, slug: checks[0].slug, draft_publish_at: checks[0].date },
    checks[0]
  )
}
