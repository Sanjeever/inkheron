import { env } from 'cloudflare:workers'
import { z } from 'zod'
import {
  catalog,
  chunk,
  chunkSize,
  sections,
  draftBackup,
  revisionBackup,
  archiveImage,
  restorePlan,
} from '../shared/archive'
import { HttpError, json } from './auth'
import { renderRevision } from './content'
import { readImage } from './media'

async function index() {
  const db = env.DB
  const [settings, translations, history, paths, images, features] =
    await db.batch([
      db.prepare(
        'select name,author,layout,locale,timezone,post_pattern from site'
      ),
      db.prepare(`select t.id,t.path,t.published_at,t.current_revision,t.trashed_at,t.visibility,t.reader_salt,t.reader_digest,
      t.comments_open,t.import_key,g.name as series_name,g.position,
      c.created_at,d.updated_at,d.version from content_translations t left join series g on g.translation_id=t.id join contents c on c.id=t.content_id
      join content_drafts d on d.id=t.id order by t.id`),
      db.prepare(
        'select id,translation_id,version,created_at from content_revisions order by id'
      ),
      db.prepare('select path,translation_id from path_history order by path'),
      db.prepare(
        'select id,owner,name,mime,size,created_at from media order by id'
      ),
      db.prepare(`select extensions,analytics,comments_enabled,(select count(*) from comments) as comments,
    (select count(*) from daily_views) as daily_views,(select count(*) from showcases) as showcases from site`),
    ])
  return json(
    catalog.parse({
      format: catalog.shape.format.value,
      features: features.results[0],
      site: settings.results[0],
      drafts: translations.results,
      revisions: history.results,
      aliases: paths.results,
      media: images.results,
    })
  )
}

// 各条记录先独立校验并暂存。最后的 D1 批次在同一事务内检查空站并切换线上版本。
export function restoreStatements(batch: string, input: unknown) {
  const plan = restorePlan.parse(input)
  const db = env.DB
  const apply = (sql: string) => db.prepare(sql).bind(batch)
  const marker = (kind: string) =>
    db
      .prepare("insert into restore_stage values(?,?, 'site',?)")
      .bind(batch, kind, JSON.stringify(plan))
  const s = plan.site
  const f = plan.features
  return [
    marker('commit'),
    db.prepare('delete from sample_items'),
    db
      .prepare(
        'update site set name=?,author=?,layout=?,timezone=?,locale=?,post_pattern=?,comments_enabled=?,analytics=?,extensions=? where id=1'
      )
      .bind(
        s.name,
        s.author,
        s.layout,
        s.timezone,
        s.locale,
        s.post_pattern,
        f.comments_enabled,
        f.analytics,
        f.extensions
      ),
    apply(`insert into contents(id,kind,created_at)
        select distinct payload->>'$.entry.content_id',payload->>'$.entry.kind',payload->>'$.meta.created_at'
        from restore_stage where batch=? and kind='draft'`),
    apply(`insert into content_translations(id,content_id,locale,visibility,path,published_at,trashed_at,reader_salt,reader_digest,comments_open,import_key)
        select id,payload->>'$.entry.content_id',payload->>'$.entry.locale',payload->>'$.meta.visibility',
          payload->>'$.meta.path',payload->>'$.meta.published_at',payload->>'$.meta.trashed_at',payload->>'$.meta.reader_salt',payload->>'$.meta.reader_digest',
          payload->>'$.meta.comments_open',payload->>'$.meta.import_key'
        from restore_stage where batch=? and kind='draft'`),
    apply(`insert into series(translation_id,name,position) select id,payload->>'$.meta.series_name',payload->>'$.meta.position'
        from restore_stage where batch=? and kind='draft' and payload->>'$.meta.series_name' is not null`),
    apply(`insert into content_drafts(id,version,title,slug,description,tags,markdown,draft_visibility,draft_publish_at,updated_at)
        select id,payload->>'$.entry.version',payload->>'$.entry.title',payload->>'$.entry.slug',payload->>'$.entry.description',
          payload->>'$.entry.tags',payload->>'$.entry.markdown',payload->>'$.entry.draft_visibility',payload->>'$.entry.draft_publish_at',payload->>'$.meta.updated_at'
        from restore_stage where batch=? and kind='draft'`),
    apply(`insert into path_history(path,translation_id) select a.value,s.id
        from restore_stage s,json_each(s.payload,'$.aliases') a where s.batch=? and s.kind='draft'`),
    apply(`insert into media(id,owner,name,mime,size,created_at)
        select id,payload->>'$.owner',payload->>'$.name',payload->>'$.mime',payload->>'$.size',payload->>'$.created_at'
        from restore_stage where batch=? and kind='media'`),
    apply(`insert into content_revisions(id,translation_id,version,title,description,tags,markdown,created_at)
        select id,payload->>'$.translation_id',payload->>'$.version',payload->>'$.title',payload->>'$.description',
          payload->>'$.tags',payload->>'$.markdown',payload->>'$.created_at'
        from restore_stage where batch=? and kind='revision'`),
    apply(
      `insert into content_renders(id,html) select id,payload from restore_stage where batch=? and kind='html'`
    ),
    apply(`insert into media_references(revision_id,media_id) select s.id,a.value from restore_stage s,
        json_each(s.payload,'$.images') a where s.batch=? and s.kind='revision'`),
    apply(`update content_translations set current_revision=s.payload->>'$.meta.current_revision'
        from restore_stage s where s.batch=? and s.kind='draft' and content_translations.id=s.id`),
    apply(`insert into comments(id,translation_id,parent_id,name,body,author,state,created_at,read_at)
        select j.value->>'$.id',j.value->>'$.translation_id',j.value->>'$.parent_id',j.value->>'$.name',j.value->>'$.body',j.value->>'$.author',j.value->>'$.state',j.value->>'$.created_at',j.value->>'$.read_at'
        from restore_stage s,json_each(s.payload) j where s.batch=? and s.kind='comments'`),
    apply(`insert into daily_views(day,translation_id,source,views)
        select j.value->>'$.day',j.value->>'$.translation_id',j.value->>'$.source',j.value->>'$.views'
        from restore_stage s,json_each(s.payload) j where s.batch=? and s.kind='daily_views'`),
    apply(`insert into showcases(id,kind,locale,title,description,links,image_id,position,visible)
        select j.value->>'$.id',j.value->>'$.kind',j.value->>'$.locale',j.value->>'$.title',j.value->>'$.description',j.value->>'$.links',j.value->>'$.image_id',j.value->>'$.position',j.value->>'$.visible'
        from restore_stage s,json_each(s.payload) j where s.batch=? and s.kind='showcases'`),
    marker('verify'),
    apply('delete from restore_stage where batch=?'),
  ]
}
async function activate(batch: string, input: unknown) {
  try {
    await env.DB.batch(restoreStatements(batch, input))
  } catch (error) {
    if (String(error).includes('nonempty site'))
      throw new HttpError(409, 'nonempty')
    if (
      /incomplete archive|constraint|invalid revision|invalid alias/i.test(
        String(error)
      )
    )
      throw new HttpError(400, 'archive')
    throw error
  }
  return json({})
}
export async function backup(request: Request, url: URL, parts: string[]) {
  const db = env.DB
  if (request.method === 'GET' && parts[1] === 'records') {
    const kind = z.enum(sections).parse(url.searchParams.get('kind'))
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(5000000)
      .parse(url.searchParams.get('offset'))
    const source = {
      showcases:
        'select id,kind,locale,title,description,image_id,links,position,visible from showcases order by id',
      comments:
        'select id,translation_id,parent_id,name,body,state,author,created_at,read_at from comments order by id',
      daily_views:
        'select day,translation_id,source,views from daily_views order by day,translation_id,source',
    }
    const { results } = await db
      .prepare(source[kind] + ' limit ? offset ?')
      .bind(chunkSize, offset)
      .all()
    const rows =
      kind === 'showcases'
        ? results.map(r => ({ ...r, links: JSON.parse(String(r.links)) }))
        : results
    return json(chunk.parse({ kind, offset, rows }))
  }
  if (request.method === 'GET' && parts[1] === 'pending') {
    return json(
      (await db.prepare('select distinct batch from restore_stage').all())
        .results
    )
  }
  if (request.method === 'GET') return index()
  const batch = z.uuid().parse(parts[1])
  const kind = parts[2]
  if (request.method === 'DELETE' && !kind) {
    const [pending] = await db.batch<{ id: string }>([
      db
        .prepare(`insert or ignore into pending_media_deletes(id)
        select s.id from restore_stage s where batch=? and kind='media'
        and not exists(select 1 from media where id=s.id) returning id`)
        .bind(batch),
      db.prepare('delete from restore_stage where batch=?').bind(batch),
    ])
    const keys = pending.results.map(row => row.id)
    for (let offset = 0; offset < keys.length; offset += 500) {
      const chunk = keys.slice(offset, offset + 500)
      await env.MEDIA.delete(chunk)
      await db
        .prepare(
          'delete from pending_media_deletes where id in (select value from json_each(?))'
        )
        .bind(JSON.stringify(chunk))
        .run()
    }
    return json({})
  }
  if (
    await db
      .prepare(
        'select 1 where exists(select 1 from contents) or exists(select 1 from media) or exists(select 1 from showcases)'
      )
      .first()
  )
    throw new HttpError(409, 'nonempty')
  const stage = (type: string, id: string, payload: string) =>
    db
      .prepare(
        'insert or replace into restore_stage(batch,kind,id,payload) values(?,?,?,?)'
      )
      .bind(batch, type, id, payload)
  if (request.method === 'PUT' && kind === 'media') {
    const { bytes, size, mime } = await readImage(request)
    const meta = archiveImage.parse({
      ...Object.fromEntries(url.searchParams),
      owner: url.searchParams.get('owner'),
      created_at: Number(url.searchParams.get('created_at')),
      size,
      mime,
    })
    const object = await env.MEDIA.put(meta.id, bytes, {
      onlyIf: { etagDoesNotMatch: '*' },
      customMetadata: { batch },
    })
    if (
      !object &&
      (await env.MEDIA.head(meta.id))?.customMetadata?.batch !== batch
    )
      throw new HttpError(409, 'conflict')
    try {
      await stage(kind, meta.id, JSON.stringify(meta)).run()
    } catch (error) {
      if (object) await env.MEDIA.delete(meta.id)
      throw error
    }
    return json({})
  }
  if (request.method !== 'POST') throw new HttpError(405, 'method')
  const data = await request.json()
  if (kind === 'commit') return activate(batch, data)
  if (kind === 'records') {
    const part = chunk.parse(data)
    const payload = JSON.stringify(part.rows)
    if (new TextEncoder().encode(payload).length > 1900000)
      throw new HttpError(413, 'large')
    await stage(part.kind, String(part.offset), payload).run()
    return json({})
  }
  if (kind === 'draft') {
    const record = draftBackup.parse(data)
    await stage(kind, record.entry.id, JSON.stringify(record)).run()
  } else if (kind === 'revision') {
    const record = revisionBackup.parse(data)
    const { html, images } = renderRevision(record.markdown)
    await db.batch([
      stage(kind, record.id, JSON.stringify({ ...record, images })),
      stage('html', record.id, html),
    ])
  } else throw new HttpError(404, 'missing')
  return json({})
}
