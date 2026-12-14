import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { HttpError, json } from './auth'
import { command, guest, moderation } from '../shared/comments'

const open = (by: 'id' | 'path') =>
  `select t.id from content_translations t join content_revisions r on r.id=t.current_revision where t.${by}=? and t.trashed_at is null and t.visibility='public' and t.published_at<=? and t.comments_open=1 and (select comments_enabled from site)=1`

export function approvedComments(
  by: 'id' | 'path',
  value: string,
  now: number,
  start = 0
) {
  return env.DB.prepare(`select c.id,c.name,c.body,c.author,c.created_at,p.name as parent_name,c.parent_id
    from comments c left join comments p on p.id=c.parent_id and p.translation_id=c.translation_id and p.state='approved'
    where c.translation_id in (${open(by)}) and c.state='approved'
    order by c.created_at desc,c.id limit 21 offset ?`).bind(value, now, start)
}
const offset = (url: URL) =>
  z.coerce
    .number()
    .int()
    .min(0)
    .max(1000000)
    .parse(url.searchParams.get('offset'))
export async function discussion(req: Request, url: URL, id: string) {
  z.uuid().parse(id)
  const db = env.DB
  if (req.method === 'GET') {
    return json(
      (await approvedComments('id', id, Date.now(), offset(url)).all()).results
    )
  }
  if (req.method !== 'POST') throw new HttpError(405, 'method')
  if (
    !(
      await env.COMMENT_LIMIT.limit({
        key: req.headers.get('CF-Connecting-IP') ?? 'local',
      })
    ).success
  )
    throw new HttpError(429, 'limit')
  if (Number(req.headers.get('Content-Length')) > 20000)
    throw new HttpError(413, 'large')
  const data = guest.parse(await req.json())
  if (env.TURNSTILE_SITE_KEY || env.TURNSTILE_SECRET) {
    if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY)
      throw new HttpError(503, 'config')
    if (!data.challenge) throw new HttpError(403, 'challenge')
    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET,
          response: data.challenge,
        }),
      }
    )
    const result = await res.json<{
      success: boolean
      hostname: string
      action: string
    }>()
    if (
      !res.ok ||
      !result.success ||
      result.hostname !== url.hostname ||
      result.action !== 'comment'
    )
      throw new HttpError(403, 'challenge')
  }
  const now = Date.now()
  const added = await db
    .prepare(`insert into comments(id,translation_id,parent_id,name,body,author,state,created_at)
 select ?,x.id,?,?,?,0,'pending',? from (${open('id')}) x
 where (? is null or exists(select 1 from comments where id=? and translation_id=x.id and state='approved'))
 and not exists(select 1 from comments where translation_id=x.id and body=? and created_at>?)`)
    .bind(
      crypto.randomUUID(),
      data.parent_id,
      data.name,
      data.body,
      now,
      id,
      now,
      data.parent_id,
      data.parent_id,
      data.body,
      now - 600000
    )
    .run()
  if (!added.meta.changes) throw new HttpError(409, 'duplicate')
  return json({ state: 'pending' }, 201)
}

export async function moderate(req: Request, url: URL) {
  const db = env.DB
  if (req.method === 'GET') {
    const filter = moderation
      .or(z.enum(['inbox', 'unread']))
      .parse(url.searchParams.get('filter'))
    const inbox = filter === 'inbox' || filter === 'unread'
    const where = inbox
      ? "c.author=0 and c.state<>'spam'" +
        (filter === 'unread' ? ' and c.read_at is null' : '')
      : 'c.state=?'
    const [site, rows] = await db.batch<Record<string, unknown>>([
      db.prepare('select comments_enabled from site'),
      db
        .prepare(
          `select c.*,d.title from comments c join content_drafts d on d.id=c.translation_id where ${where} order by c.created_at desc,c.id limit 21 offset ?`
        )
        .bind(...(inbox ? [] : [filter]), offset(url)),
    ])
    return json({
      enabled: !!site.results[0].comments_enabled,
      rows: rows.results,
    })
  }
  if (req.method !== 'POST') throw new HttpError(405, 'method')
  const d = command.parse(await req.json())
  let statement: D1PreparedStatement
  switch (d.action) {
    case 'configure':
      statement = d.translation_id
        ? db
            .prepare(
              'update content_translations set comments_open=? where id=?'
            )
            .bind(+d.enabled, d.translation_id)
        : db.prepare('update site set comments_enabled=?').bind(+d.enabled)
      break
    case 'mark':
      statement = db
        .prepare(
          'update comments set read_at=? where id in (select value from json_each(?)) and author=0'
        )
        .bind(d.read ? Date.now() : null, JSON.stringify(d.ids))
      break
    case 'review':
      statement = db
        .prepare('update comments set state=?,read_at=? where id=?')
        .bind(d.state, Date.now(), d.id)
      break
    case 'delete':
      await db.batch([
        db
          .prepare('update comments set parent_id=null where parent_id=?')
          .bind(d.id),
        db.prepare('delete from comments where id=?').bind(d.id),
      ])
      return json({})
    case 'reply':
      statement = db
        .prepare(
          `insert into comments(id,translation_id,parent_id,name,body,author,state,created_at,read_at) select ?,translation_id,id,(select author from site),?,1,'approved',?,? from comments where id=? and state='approved'`
        )
        .bind(crypto.randomUUID(), d.body, Date.now(), Date.now(), d.id)
      break
  }
  if (!(await statement.run()).meta.changes)
    throw new HttpError(409, 'conflict')
  return json({})
}
