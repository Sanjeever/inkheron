import { env } from 'cloudflare:workers'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { HttpError, json } from './auth'
import { issue, permission } from '../shared/tokens'
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export async function authorize(request: Request, parts: string[]) {
  const secret = request.headers
    .get('Authorization')
    ?.match(/^Bearer (ih_[a-f0-9]{64})$/)?.[1]
  if (!secret) throw new HttpError(401, 'credentials')
  const key = hash(secret)
  const client = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.API_LIMIT.limit({ key: client })).success)
    throw new HttpError(429, 'limit')
  const now = Date.now()
  const token = await env.DB.prepare(
    'select id,scopes,last_used_at from api_tokens where digest=? and expires_at>?'
  )
    .bind(key, now)
    .first<{ id: string; scopes: string; last_used_at: number | null }>()
  if (!token) throw new HttpError(401, 'credentials')
  const required = permission(request.method, parts)
  if (!required || !token.scopes.split(',').includes(required))
    throw new HttpError(403, 'scope')
  if (!(await env.API_LIMIT.limit({ key: token.id })).success)
    throw new HttpError(429, 'limit')
  if (!token.last_used_at || token.last_used_at <= now - 60000)
    await env.DB.prepare(
      'update api_tokens set last_used_at=? where id=? and (last_used_at is null or last_used_at<=?)'
    )
      .bind(now, token.id, now - 60000)
      .run()
}
export async function tokens(request: Request, id?: string) {
  const db = env.DB
  if (request.method === 'GET' && !id)
    return json(
      (
        await db
          .prepare(
            'select id,name,scopes,created_at,expires_at,last_used_at from api_tokens order by created_at desc limit 50'
          )
          .all()
      ).results
    )
  if (request.method === 'DELETE' && id) {
    await db
      .prepare('delete from api_tokens where id=?')
      .bind(z.uuid().parse(id))
      .run()
    return json({})
  }
  if (request.method !== 'POST' || id) throw new HttpError(405, 'method')
  const input = issue.parse(await request.json())
  const secret = 'ih_' + randomBytes(32).toString('hex')
  const now = Date.now()
  const result = await db
    .prepare(
      'insert into api_tokens(id,name,digest,scopes,created_at,expires_at) select ?,?,?,?,?,? where (select count(*) from api_tokens)<50'
    )
    .bind(
      crypto.randomUUID(),
      input.name,
      hash(secret),
      input.scopes.join(','),
      now,
      now + 86400000 * input.days
    )
    .run()
  if (!result.meta.changes) throw new HttpError(409, 'capacity')
  return json({ token: secret }, 201)
}
