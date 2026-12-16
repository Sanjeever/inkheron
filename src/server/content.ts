import { env } from 'cloudflare:workers'
import { z } from 'zod'
import { HttpError, json } from './http'
import { saveSettings } from './site'
import { listDrafts, menuPages, readDraft, save } from './drafts'
import { publishDraft } from './publication'

function purgeStatements(target: string, ...params: string[]) {
  const db = env.DB
  const match = `in (${target})`
  return [
    ...['path_history', 'content_revisions', 'content_drafts'].map(table =>
      db
        .prepare(
          `delete from ${table} where ${table === 'content_drafts' ? 'id' : 'translation_id'} ${match}`
        )
        .bind(...params)
    ),
    db
      .prepare(`delete from content_translations where id ${match}`)
      .bind(...params),
    db.prepare(
      'delete from contents where not exists(select 1 from content_translations where content_id=contents.id)'
    ),
  ]
}
export async function manage(request: Request, parts: string[]) {
  const [resource, id, action] = parts
  const db = env.DB
  const method = request.method
  if (resource === 'settings' && id === 'pages' && method === 'GET')
    return menuPages()
  if (resource === 'settings' && method === 'PUT')
    return saveSettings(await request.json())
  if (resource !== 'posts') throw new HttpError(404, 'missing')
  if (!id) {
    if (method === 'GET') return listDrafts(new URL(request.url).searchParams)
    if (method === 'PUT') return save(await request.json())
  }
  if (id === 'batch' && method === 'POST') {
    const { ids, action } = z
      .object({
        ids: z.array(z.uuid()).min(1).max(20),
        action: z.enum(['trash', 'restore', 'purge']),
      })
      .parse(await request.json())
    const target = 'select value from json_each(?)'
    const keys = JSON.stringify(ids)
    if (action !== 'purge') {
      await db
        .prepare(
          `update content_translations set trashed_at=? where id in (${target})`
        )
        .bind(action === 'trash' ? Date.now() : null, keys)
        .run()
    } else {
      await db.batch(
        purgeStatements(
          `select id from content_translations where trashed_at is not null and id in (${target})`,
          keys
        )
      )
    }
    return json({})
  }
  z.uuid().parse(id)
  if (method === 'GET') {
    if (action === 'history')
      return json(
        (
          await db
            .prepare(
              'select id,title,version,created_at from content_revisions where translation_id=? order by version desc'
            )
            .bind(id)
            .all()
        ).results
      )
    if (action) {
      const snapshot = await db
        .prepare(
          'select title,description,tags,markdown from content_revisions where id=? and translation_id=?'
        )
        .bind(z.uuid().parse(action), id)
        .first()
      if (!snapshot) throw new HttpError(404, 'missing')
      return json(snapshot)
    }
    return json(await readDraft(id))
  }
  if (method === 'POST') {
    if (action === 'publish') return publishDraft(id, await request.json())
    if (action === 'withdraw')
      await db
        .prepare(
          'update content_translations set current_revision=null,path=null,published_at=null where id=?'
        )
        .bind(id)
        .run()
    else if (action === 'trash' || action === 'restore')
      await db
        .prepare('update content_translations set trashed_at=? where id=?')
        .bind(action === 'trash' ? Date.now() : null, id)
        .run()
    else throw new HttpError(404, 'missing')
    return json({})
  }
  throw new HttpError(405, 'method')
}
