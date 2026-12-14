import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { sourceFor } from '../shared/traffic'
import { HttpError, json } from './auth'

const visible =
  "t.trashed_at is null and t.visibility='public' and t.current_revision is not null and t.published_at<=?"
export async function sample(request: Request, id: string) {
  const source = sourceFor(request)
  if (!source || Math.random() >= 0.25) return
  await env.DB.prepare(`insert into daily_views(day,translation_id,source,views)
 select date('now'),id,?,1 from content_translations t where id=? and ${visible} and (select analytics from site)=1
 on conflict(day,translation_id,source) do update set views=views+1`)
    .bind(source, id, Date.now())
    .run()
}
export async function traffic(req: Request) {
  const db = env.DB
  if (req.method === 'PUT') {
    const d = z.object({ enabled: z.boolean() }).parse(await req.json())
    await db.prepare('update site set analytics=?').bind(+d.enabled).run()
    return json({})
  }
  if (req.method !== 'GET') throw new HttpError(405, 'method')
  const aggregate = (field: string, group: string, order: string) =>
    db
      .prepare(
        `select ${field} as label,sum(v.views) as total from daily_views v join content_translations t on v.translation_id=t.id join content_revisions r on r.id=t.current_revision where day between date('now','-29 day') and date('now') and ${visible} group by ${group} order by ${order} limit 30`
      )
      .bind(Date.now())
  const [site, days, pages, sources] = await db.batch<Record<string, unknown>>([
    db.prepare("select analytics,date('now') as today from site"),
    aggregate('day', 'day', 'day desc'),
    aggregate("coalesce(nullif(r.title,''),t.path)", 't.id', 'total desc'),
    aggregate('source', 'source', 'total desc'),
  ])
  return json({
    enabled: !!site.results[0].analytics,
    today: site.results[0].today,
    days: days.results,
    pages: pages.results,
    sources: sources.results,
  })
}
