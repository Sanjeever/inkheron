import { env } from 'cloudflare:workers'
import { discoverable, listing, published } from './public-content'
import type { Locale, PublicItem } from '../shared/content'
export async function tags(
  lang: Locale,
  key: string | undefined,
  page: number
) {
  const from =
    published +
    ' join revision_tags g on g.revision_id=r.id where ' +
    discoverable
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
  const rows = await env.DB.prepare(
    listing +
      ' ' +
      from +
      ' and g.name=? order by t.published_at desc,t.id limit 16 offset ?'
  )
    .bind(...params, name, page * 15)
    .all<PublicItem>()
  return {
    name,
    posts: rows.results.slice(0, 15),
    more: rows.results.length > 15,
  }
}
