import { env } from 'cloudflare:workers'
import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ready, server } from 'opaque-worker'
import { siteInfo } from '../shared/content'

export class HttpError extends Error {
  constructor(
    public status: number,
    code: string
  ) {
    super(code)
  }
}
export const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {}
) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...headers },
  })
const hash = (input: string) => createHash('sha256').update(input).digest('hex')
const cookieName = 'inkheron_session'
const ttl = 30 * 86400
const cookie = (value: string) => ({
  'Set-Cookie':
    cookieName +
    '=' +
    value +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
    (value ? ttl : 0),
})
const session = (request: Request) =>
  request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)inkheron_session=([a-f0-9-]+)/)?.[1]
export async function signedIn(request: Request) {
  const token = session(request)
  return (
    !!token &&
    !!(await env.DB.prepare(
      'select 1 from sessions where digest=? and expires>?'
    )
      .bind(hash(token), Date.now())
      .first())
  )
}
export function checkOrigin(request: Request) {
  if (
    request.method !== 'GET' &&
    request.headers.get('Origin') !== new URL(request.url).origin
  )
    throw new HttpError(403, 'origin')
}
const token = z.string().min(1).max(2048)
const credentials = z.object({
  username: z.string().trim().min(1).max(72),
  message: token,
})
const init = credentials.extend({ setup_key: token })
export async function auth(request: Request, action: string) {
  const db = env.DB
  if (action === 'status' && request.method === 'GET') {
    const site = await db
      .prepare('select name,author,locale,timezone,layout from site')
      .first()
    return json({ site, authenticated: !!site && (await signedIn(request)) })
  }
  if (request.method !== 'POST') throw new HttpError(405, 'method')
  if (action === 'logout') {
    await db
      .prepare('delete from sessions where digest=?')
      .bind(hash(session(request) ?? ''))
      .run()
    return json({}, 200, cookie(''))
  }
  const { success } = await env.AUTH_LIMIT.limit({
    key: request.headers.get('CF-Connecting-IP') ?? 'local',
  })
  if (!success) throw new HttpError(429, 'limit')
  if (!env.OPAQUE_SERVER_SETUP) throw new HttpError(503, 'config')
  await ready
  const input = await request.json()
  const serverSetup = env.OPAQUE_SERVER_SETUP
  if (action === 'register' || action === 'setup') {
    const { username, setup_key, message } = init.parse(input)
    if (
      !env.INKHERON_SETUP_KEY ||
      !timingSafeEqual(
        Buffer.from(hash(setup_key)),
        Buffer.from(hash(env.INKHERON_SETUP_KEY))
      )
    )
      throw new HttpError(403, 'key')
    if (await db.prepare('select 1 from site').first())
      throw new HttpError(409, 'initialized')
    if (action === 'register') {
      const result = server.createRegistrationResponse({
        serverSetup,
        userIdentifier: username,
        registrationRequest: message,
      })
      return json({ response: result.registrationResponse })
    }
    const info = siteInfo.parse(input)
    await db
      .prepare(
        'insert into site(id,name,author,locale,timezone,username,credential,layout) values (1,?,?,?,?,?,?,?)'
      )
      .bind(
        info.name,
        info.author,
        info.locale,
        info.timezone,
        username,
        message,
        info.layout
      )
      .run()
    return json({}, 201)
  }
  if (action === 'login') {
    const { username, message } = credentials.parse(input)
    const admin = await db
      .prepare('select credential from site where username=?')
      .bind(username)
      .first<{ credential: string }>()
    const id = crypto.randomUUID()
    const { serverLoginState, loginResponse } = server.startLogin({
      userIdentifier: username,
      registrationRecord: admin?.credential,
      serverSetup,
      startLoginRequest: message,
    })
    await db.batch([
      db.prepare('delete from challenges where expires<=?').bind(Date.now()),
      db
        .prepare('insert into challenges values (?,?,?)')
        .bind(id, serverLoginState, Date.now() + 120000),
    ])
    return json({ id, response: loginResponse })
  }
  if (action === 'verify') {
    const { id, message } = z
      .object({ id: z.uuid(), message: token })
      .parse(input)
    const attempt = await db
      .prepare(
        'delete from challenges where id=? and expires>? returning state'
      )
      .bind(id, Date.now())
      .first<{ state: string }>()
    if (!attempt) throw new HttpError(401, 'credentials')
    try {
      server.finishLogin({
        finishLoginRequest: message,
        serverLoginState: attempt.state,
      })
    } catch {
      throw new HttpError(401, 'credentials')
    }
    const value = crypto.randomUUID() + crypto.randomUUID()
    await db.batch([
      db.prepare('delete from sessions where expires<=?').bind(Date.now()),
      db
        .prepare('insert into sessions values(?,?)')
        .bind(hash(value), Date.now() + ttl * 1000),
    ])
    return json({}, 200, cookie(value))
  }
  throw new HttpError(404, 'missing')
}
