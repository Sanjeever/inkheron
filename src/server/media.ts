import { env } from 'cloudflare:workers'
import { imageSize } from 'image-size'
import { z } from 'zod'
import { HttpError, json, signedIn } from './auth'
import { cachedObject } from './cache'
import { readerDigest, grantSql } from './reader'

export const unused = `not exists(select 1 from media_references ref where ref.media_id=media.id)
  and not exists(select 1 from showcases where image_id=media.id)
  and not exists(select 1 from content_drafts d where instr(d.markdown,media.id)>0)
  and not exists(select 1 from content_revisions r where instr(r.markdown,media.id)>0)`
export async function manageMedia(request: Request, url: URL, id?: string) {
  const db = env.DB
  if (request.method === 'GET' && url.searchParams.has('library')) {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(1000000)
      .parse(url.searchParams.get('offset'))
    if (id) {
      z.uuid().parse(id)
      return json(
        (
          await db
            .prepare(`select d.title,d.version,'draft' as state from content_drafts d where instr(d.markdown,?1)
       union all select r.title,r.version,case when t.current_revision=r.id then 'current' else 'history' end
       from content_revisions r join content_translations t on t.id=r.translation_id
       where instr(r.markdown,?1) or exists(select 1 from media_references where media_id=?1 and revision_id=r.id)
       union all select title,0,'extension' from showcases where image_id=?1
       limit 21 offset ?2`)
            .bind(id, offset)
            .all()
        ).results
      )
    }
    const q = z
      .string()
      .max(255)
      .parse(url.searchParams.get('q') ?? '')
    return json(
      (
        await db
          .prepare(
            "select id,name,size from media where (?1='' or instr(lower(name),lower(?1))) order by created_at desc,id limit 21 offset ?2"
          )
          .bind(q, offset)
          .all()
      ).results
    )
  }
  if (request.method === 'GET' && !id) {
    const items = await db
      .prepare(`select id,null as name,0 as size,0 as created_at from pending_media_deletes
      union all select id,name,size,created_at from media where ${unused}
      order by created_at limit 25`)
      .all()
    return json(items.results)
  }
  if (request.method === 'DELETE' && id) {
    z.uuid().parse(id)
    const [, pending] = await db.batch([
      db.prepare(`delete from media where id=? and ${unused}`).bind(id),
      db.prepare('select id from pending_media_deletes where id=?').bind(id),
    ])
    if (!pending.results.length) throw new HttpError(409, 'referenced')
    await env.MEDIA.delete(id)
    await db
      .prepare('delete from pending_media_deletes where id=?')
      .bind(id)
      .run()
    return json({})
  }
  if (request.method !== 'POST' || id) throw new HttpError(405, 'method')
  const owner = z.uuid().nullable().parse(url.searchParams.get('owner'))
  const name = z.string().min(1).max(255).parse(url.searchParams.get('name'))
  const { mime, bytes, size } = await readImage(request)
  if (
    owner &&
    !(await db
      .prepare(
        'select 1 from content_translations where id=? and trashed_at is null'
      )
      .bind(owner)
      .first())
  )
    throw new HttpError(404, 'missing')
  const key = crypto.randomUUID()
  await env.MEDIA.put(key, bytes)
  try {
    await db
      .prepare(
        'insert into media(id,owner,name,mime,size,created_at) values(?,?,?,?,?,?)'
      )
      .bind(key, owner, name, mime, size, Date.now())
      .run()
  } catch (error) {
    await env.MEDIA.delete(key)
    throw error
  }
  return json({ url: '/media/' + key }, 201)
}
export async function readImage(request: Request) {
  const mime = z
    .enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'])
    .parse(request.headers.get('Content-Type'))
  const limit = 10 * 1024 * 1024
  const size = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(size) || size <= 0 || size > limit || !request.body)
    throw new HttpError(413, 'large')
  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.length !== size) throw new HttpError(400, 'invalid')
  try {
    const { type, width, height } = imageSize(bytes)
    if (
      !width ||
      !height ||
      mime !== 'image/' + (type === 'jpg' ? 'jpeg' : type)
    )
      throw new Error('format')
  } catch {
    throw new HttpError(415, 'invalid')
  }
  return { mime, bytes, size }
}
export async function download(request: Request, id: string) {
  const file =
    await env.DB.prepare(`select m.mime,exists(select 1 from showcases x,site s where x.image_id=m.id and x.visible=1 and (s.extensions & case x.kind when 'projects' then 1 when 'albums' then 2 when 'profile' then 4 else 0 end)<>0) or exists(select 1 from media_references ref join content_translations t on ref.revision_id=t.current_revision
    where ref.media_id=m.id and (t.visibility in ('public','unlisted') or (t.visibility='password' and ${grantSql})) and t.trashed_at is null and t.published_at<=?) as visible from media m where m.id=?`)
      .bind(readerDigest(request), Date.now(), Date.now(), id)
      .first<{ mime: string; visible: number }>()
  if (!file || (!file.visible && !(await signedIn(request))))
    throw new HttpError(404, 'missing')
  const load = async () => {
    const object = await env.MEDIA.get(id)
    if (!object) throw new HttpError(404, 'missing')
    return new Response(object.body)
  }
  const object = file.visible
    ? await cachedObject(new URL(request.url).origin, 'media', id, load)
    : { response: await load(), hit: false }
  return new Response(object.response.body, {
    headers: {
      'Server-Timing': object.hit ? 'media_hit' : 'media_miss',
      'Content-Type': file.mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
