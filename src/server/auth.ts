import { env } from 'cloudflare:workers'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ready, server } from 'opaque-worker'
import { siteProfile } from '../shared/content'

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
const recoveryCode = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{48}$/)
function browser(request: Request) {
  const agent = request.headers.get('User-Agent') ?? ''
  if (/Edg\//.test(agent)) return 'Edge'
  if (/Firefox|FxiOS/.test(agent)) return 'Firefox'
  if (/Chrome|CriOS/.test(agent)) return 'Chrome'
  if (/Safari/.test(agent)) return 'Safari'
  return null
}
export async function auth(request: Request, action: string) {
  const db = env.DB
  if (action === 'status' && request.method === 'GET') {
    const site = await db
      .prepare(
        'select name,author,locale,timezone,post_pattern,logo_id,favicon_id,show_attribution,comments_enabled from site'
      )
      .first()
    const authenticated = !!site && (await signedIn(request))
    const missing_secrets = []
    if (!site) {
      if (!env.INKHERON_SETUP_KEY) missing_secrets.push('INKHERON_SETUP_KEY')
      if (!env.OPAQUE_SERVER_SETUP) missing_secrets.push('OPAQUE_SERVER_SETUP')
    }
    return json({ site, authenticated, missing_secrets })
  }
  if (action === 'account' || action === 'revoke') {
    if (!(await signedIn(request))) throw new HttpError(401, 'credentials')
    const digest = hash(session(request)!)
    if (action === 'account' && request.method === 'GET') {
      const [account, devices] = await db.batch<Record<string, unknown>>([
        db.prepare(
          'select username,recovery_digest is not null as has_code from site'
        ),
        db
          .prepare(
            'select device_id,browser,expires,digest=? as is_current from sessions where expires>? order by is_current desc,expires desc'
          )
          .bind(digest, Date.now()),
      ])
      return json({ ...account.results[0], sessions: devices.results })
    }
    if (action === 'revoke' && request.method === 'POST') {
      const { device_id } = z
        .object({ device_id: z.uuid().nullable() })
        .parse(await request.json())
      await db
        .prepare(
          'delete from sessions where digest<>? and (? is null or device_id=?)'
        )
        .bind(digest, device_id, device_id)
        .run()
      return json({})
    }
    throw new HttpError(405, 'method')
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
  if (action === 'enroll' || action === 'reset') {
    const { username, message, code } = credentials
      .extend({ code: recoveryCode.optional() })
      .parse(input)
    if (action === 'reset') {
      if (!code) throw new HttpError(401, 'credentials')
      const result = await db
        .prepare(`update site set credential=?,credential_version=credential_version+1,recovery_digest=null
        where username=? and recovery_digest=?`)
        .bind(message, username, hash(code))
        .run()
      if (!result.meta.changes) throw new HttpError(401, 'credentials')
      return json({}, 200, cookie(''))
    }
    const allowed = code
      ? await db
          .prepare('select 1 from site where username=? and recovery_digest=?')
          .bind(username, hash(code))
          .first()
      : await signedIn(request)
    if (!allowed) throw new HttpError(401, 'credentials')
    const result = server.createRegistrationResponse({
      serverSetup,
      userIdentifier: username,
      registrationRequest: message,
    })
    return json({ response: result.registrationResponse })
  }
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
    const info = siteProfile
      .extend({ sample: z.boolean().optional() })
      .parse(input)
    const create = db
      .prepare(
        'insert into site(id,name,author,locale,timezone,username,credential) values (1,?,?,?,?,?,?)'
      )
      .bind(
        info.name,
        info.author,
        info.locale,
        info.timezone,
        username,
        message
      )
    if (info.sample) {
      const id = crypto.randomUUID()
      const translation = crypto.randomUUID()
      const now = Date.now()
      const zh = info.locale === 'zh-CN'
      await db.batch([
        create,
        db
          .prepare(
            "insert into contents(id,kind,created_at) values (?,'post',?)"
          )
          .bind(id, now),
        db
          .prepare(
            'insert into content_translations(id,content_id,locale) values (?,?,?)'
          )
          .bind(translation, id, info.locale),
        db
          .prepare(
            "insert into content_drafts(id,version,title,slug,description,tags,markdown,draft_visibility,draft_password_listed,updated_at) values (?,1,?,'','','',?,'public',1,?)"
          )
          .bind(
            translation,
            zh ? '窗边的第一场雨' : 'Rain at the window',
            zh
              ? '## 清晨\n\n昨晚忘了关窗。醒来时，窗台上多了一排**小水珠**。\n\n> 今天的第一件事，给薄荷换个盆。'
              : '## Morning\n\nI left the window open last night. By morning the sill held a row of **tiny drops**.\n\n> First thing today, repot the mint.',
            now
          ),
      ])
    } else await create.run()
    return json({}, 201)
  }
  if (action === 'login') {
    const { username, message } = credentials.parse(input)
    const admin = await db
      .prepare(
        'select credential,credential_version from site where username=?'
      )
      .bind(username)
      .first<{ credential: string; credential_version: number }>()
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
        .prepare(
          'insert into challenges(id,state,expires,credential_version) values (?,?,?,?)'
        )
        .bind(
          id,
          serverLoginState,
          Date.now() + 120000,
          admin?.credential_version ?? 0
        ),
    ])
    return json({ id, response: loginResponse })
  }
  if (action === 'verify') {
    const { id, message, operation, record } = z
      .object({
        id: z.uuid(),
        message: token,
        operation: z.enum(['password', 'recovery']).optional(),
        record: token.optional(),
      })
      .parse(input)
    const attempt = await db
      .prepare(
        'delete from challenges where id=? and expires>? returning state,credential_version'
      )
      .bind(id, Date.now())
      .first<{ state: string; credential_version: number }>()
    if (!attempt) throw new HttpError(401, 'credentials')
    try {
      server.finishLogin({
        finishLoginRequest: message,
        serverLoginState: attempt.state,
      })
    } catch {
      throw new HttpError(401, 'credentials')
    }
    const version = attempt.credential_version
    if (operation) {
      if (!(await signedIn(request))) throw new HttpError(401, 'credentials')
      if (operation === 'password') {
        const result = await db
          .prepare(
            'update site set credential=?,credential_version=credential_version+1,recovery_digest=null where credential_version=?'
          )
          .bind(token.parse(record), version)
          .run()
        if (!result.meta.changes) throw new HttpError(401, 'credentials')
        return json({}, 200, cookie(''))
      }
      const code = randomBytes(24).toString('hex')
      const result = await db
        .prepare('update site set recovery_digest=? where credential_version=?')
        .bind(hash(code), version)
        .run()
      if (!result.meta.changes) throw new HttpError(401, 'credentials')
      return json({ code })
    }
    const value = crypto.randomUUID() + crypto.randomUUID()
    const [, created] = await db.batch([
      db.prepare('delete from sessions where expires<=?').bind(Date.now()),
      db
        .prepare(
          'insert into sessions(digest,expires,device_id,browser) select ?,?,?,? from site where credential_version=?'
        )
        .bind(
          hash(value),
          Date.now() + ttl * 1000,
          crypto.randomUUID(),
          browser(request),
          version
        ),
    ])
    if (!created.meta.changes) throw new HttpError(401, 'credentials')
    return json({}, 200, cookie(value))
  }
  throw new HttpError(404, 'missing')
}
