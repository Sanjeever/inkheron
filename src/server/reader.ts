import { env } from 'cloudflare:workers'
import { createHash } from 'node:crypto'
import { readerKey } from '../shared/content'
import { HttpError, json } from './auth'

const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex')
const reader = (request: Request) =>
  request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)__Host-inkheron_reader=([a-f0-9-]{36})(?:;|$)/)?.[1]
export const readerDigest = (request: Request) => digest(reader(request) ?? '')
export const grantSql = `exists(select 1 from reader_grants g where g.digest=? and g.translation_id=t.id and g.expires>?)`
export const passwordDigest = (proof: string) =>
  digest('inkheron:reader:' + proof)

export async function unlock(request: Request) {
  const { success } = await env.AUTH_LIMIT.limit({
    key: 'reader:' + (request.headers.get('CF-Connecting-IP') ?? 'local'),
  })
  if (!success) throw new HttpError(429, 'limit')
  const { salt, proof } = readerKey.parse(await request.json())
  const token = reader(request) ?? crypto.randomUUID()
  const now = Date.now()
  const [, result] = await env.DB.batch([
    env.DB.prepare('delete from reader_grants where expires<=?').bind(now),
    env.DB.prepare(`insert or replace into reader_grants(digest,translation_id,expires)
      select ?,id,? from content_translations where reader_salt=? and reader_digest=? and
      visibility='password' and current_revision is not null and published_at<=? and trashed_at is null`).bind(
      digest(token),
      now + 86400000,
      salt,
      passwordDigest(proof),
      now
    ),
  ])
  if (!result.meta.changes) throw new HttpError(401, 'reader')
  return json({}, 200, {
    'Set-Cookie':
      '__Host-inkheron_reader=' +
      token +
      '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400',
  })
}
