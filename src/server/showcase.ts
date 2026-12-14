import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { locale, type Locale } from '../shared/content'
import { section, showcase, type Showcase } from '../shared/showcase'
import { sections } from '../shared/paths'
import { HttpError, json } from './auth'

export async function showcases(
  kind: keyof typeof sections,
  lang: Locale,
  offset: number,
  admin = false
) {
  const visibility = admin
    ? ''
    : 'and visible=1 and ((select extensions from site) & ' +
      sections[kind] +
      ')<>0'
  const rows = await env.DB.prepare(
    `select * from showcases where kind=? and locale=? ${visibility} order by position,id limit 21 offset ?`
  )
    .bind(kind, lang, offset)
    .all<Omit<Showcase, 'links'> & { links: string }>()
  return rows.results.map(row => ({
    ...row,
    links: JSON.parse(row.links) as Showcase['links'],
  }))
}
export async function manageShowcase(req: Request, url: URL, id?: string) {
  const db = env.DB
  if (req.method === 'GET') {
    const params = url.searchParams
    const kind = section.parse(params.get('kind'))
    const lang = locale.parse(params.get('locale'))
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(1000000)
      .parse(params.get('offset'))
    const mask = await db
      .prepare('select extensions from site')
      .first<number>('extensions')
    return json({
      enabled: !!(mask! & sections[kind]),
      rows: await showcases(kind, lang, offset, true),
    })
  }
  if (req.method === 'DELETE') {
    await db
      .prepare('delete from showcases where id=?')
      .bind(z.uuid().parse(id))
      .run()
  } else if (req.method === 'POST') {
    const d = z
      .object({ kind: section, enabled: z.boolean() })
      .parse(await req.json())
    await db
      .prepare('update site set extensions=(extensions & ~?) | ?')
      .bind(sections[d.kind], d.enabled ? sections[d.kind] : 0)
      .run()
  } else if (req.method === 'PUT') {
    const d = showcase.parse(await req.json())
    try {
      await db
        .prepare(`insert into showcases(id,kind,locale,title,description,links,image_id,position,visible) values(?,?,?,?,?,?,?,?,?)
 on conflict(id) do update set title=excluded.title,description=excluded.description,links=excluded.links,image_id=excluded.image_id,position=excluded.position,visible=excluded.visible`)
        .bind(
          d.id,
          d.kind,
          d.locale,
          d.title,
          d.description,
          JSON.stringify(d.links),
          d.image_id,
          d.position,
          d.visible
        )
        .run()
    } catch (e) {
      if (String(e).includes('constraint')) throw new HttpError(409, 'conflict')
      throw e
    }
  } else throw new HttpError(405, 'method')
  return json({})
}
