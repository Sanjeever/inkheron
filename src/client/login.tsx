import { useState, type FormEvent } from 'react'
import { Logo, Select, words, Theme } from '../shared/ui'
import type { Locale } from '../shared/content'
import { api, explain } from './api'

export async function enroll(
  username: string,
  password: string,
  options: { setup_key?: FormDataEntryValue; code?: string }
) {
  const { client, ready } = await import('@serenity-kit/opaque')
  await ready
  const start = client.startRegistration({ password })
  const { response } = await api<{ response: string }>(
    options.setup_key ? 'auth/register' : 'auth/enroll',
    'POST',
    {
      username,
      ...options,
      message: start.registrationRequest,
    }
  )
  const { registrationRecord } = client.finishRegistration({
    clientRegistrationState: start.clientRegistrationState,
    registrationResponse: response,
    password,
  })
  return registrationRecord
}
export async function prove(username: string, password: string) {
  const { client, ready } = await import('@serenity-kit/opaque')
  await ready
  const start = client.startLogin({ password })
  const { id, response } = await api<{ id: string; response: string }>(
    'auth/login',
    'POST',
    { username, message: start.startLoginRequest }
  )
  const result = client.finishLogin({
    password,
    clientLoginState: start.clientLoginState,
    loginResponse: response,
  })
  if (!result) throw new Error('credentials')
  return { id, message: result.finishLoginRequest }
}

async function setupProof(secret: string) {
  const bytes = new TextEncoder().encode('inkheron/setup/' + secret.trim())
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b =>
    b.toString(16).padStart(2, '0')
  ).join('')
}
function WorkerSetup({
  lang,
  recheck,
}: {
  lang: Locale
  recheck: (proof: string) => Promise<void>
}) {
  const t = words(lang)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (value) {
        await recheck(await setupProof(value))
        setError(
          t(
            '配置尚未生效，请部署后重试。',
            'Still waiting for the secret. Deploy and retry.'
          )
        )
      } else {
        const { ready, server } = await import('@serenity-kit/opaque')
        await ready
        setValue(server.createSetup())
      }
    } catch (e) {
      setError(explain(lang, e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className='stack setup' onSubmit={submit}>
      <Logo />
      <h1>{t('连接 Cloudflare', 'Connect Cloudflare')}</h1>
      <p>
        {t(
          '在 Worker 的「设置 → 变量和机密」添加以下 Secret，保存并部署。请离线保管密钥，保留此页。',
          'In your Worker, add this Secret under Settings → Variables and Secrets, then deploy. Save a copy offline and keep this tab open.'
        )}
      </p>
      <div>
        <label htmlFor='setup-secret'>OPAQUE_SERVER_SETUP</label>
        {value && (
          <div className='row'>
            <input
              id='setup-secret'
              type='password'
              autoComplete='off'
              readOnly
              value={value}
              onFocus={e => e.target.select()}
            />
            <button
              type='button'
              className='secondary'
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(value)
                  setCopied(true)
                  setError('')
                } catch {
                  setError(
                    t(
                      '请选中密钥并手动复制。',
                      'Select the secret and copy it manually.'
                    )
                  )
                }
              }}
            >
              {copied ? t('已复制', 'Copied') : t('复制', 'Copy')}
            </button>
          </div>
        )}
      </div>
      {error && <p role='alert'>{error}</p>}
      <button className='primary' disabled={busy}>
        {value
          ? t('检查配置', 'Check configuration')
          : t('生成密钥', 'Generate secret')}
      </button>
    </form>
  )
}

export function Login({
  lang,
  setup,
  missing,
  toggle,
  done,
}: {
  lang: Locale
  setup: boolean
  missing: boolean
  toggle: () => void
  done: () => Promise<void>
}) {
  const t = words(lang)
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(false)
  const [setupKey, setSetupKey] = useState<string>()
  const [sample, setSample] = useState(false)
  const [locale, setLocale] = useState(lang)
  const [zone, setZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone
  )
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { username, password, confirmation, ...info } = Object.fromEntries(
      new FormData(event.currentTarget)
    )
    if ((setup || reset) && confirmation !== password)
      return setError(t('两次输入的密码不一致。', 'Passwords do not match.'))
    setBusy(true)
    setError('')
    try {
      const name = String(username).trim()
      const secret = String(password)
      if (reset) {
        const code = String(info.code).trim()
        const message = await enroll(name, secret, { code })
        await api('auth/reset', 'POST', { username: name, code, message })
      } else if (setup) {
        const setup_key =
          setupKey ?? (await setupProof(String(info.setup_secret)))
        const message = await enroll(name, secret, {
          setup_key,
        })
        await api('auth/setup', 'POST', {
          name: info.name,
          author: info.author,
          timezone: info.timezone,
          locale: info.locale,
          setup_key,
          username: name,
          message,
          sample,
        })
      }
      await api('auth/verify', 'POST', await prove(name, secret))
      await done()
    } catch (e) {
      if (e instanceof Error && e.message === 'key') setSetupKey(undefined)
      setError(explain(lang, e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className='login'>
      <div className='row tools'>
        <button onClick={toggle}>{t('English', '简体中文')}</button>
        <Theme lang={lang} />
      </div>
      {missing ? (
        <WorkerSetup
          lang={lang}
          recheck={key => {
            setSetupKey(key)
            return done()
          }}
        />
      ) : (
        <form
          key={String(reset)}
          onSubmit={submit}
          className={setup ? 'stack setup' : 'stack'}
        >
          <Logo />
          <h1>
            {reset
              ? t('重设密码', 'Reset password')
              : setup
                ? t('创建博客', 'Set up your blog')
                : t('登录', 'Sign in')}
          </h1>
          {setup && (
            <>
              {!setupKey && (
                <label>
                  {t('建站密钥', 'Setup key')}
                  <input
                    name='setup_secret'
                    type='password'
                    autoComplete='off'
                    required
                  />
                </label>
              )}
              <div className='pair'>
                <label>
                  {t('站点名称', 'Site name')}
                  <input name='name' required maxLength={80} />
                </label>
                <label>
                  {t('作者', 'Author')}
                  <input name='author' required maxLength={80} />
                </label>
              </div>
              <details className='setupOptions'>
                <summary>
                  {locale === 'zh-CN' ? '简体中文' : 'English'} · {zone}
                </summary>
                <div className='pair'>
                  <label>
                    {t('默认语言', 'Default language')}
                    <Select
                      name='locale'
                      value={locale}
                      onChange={e => setLocale(e.target.value as Locale)}
                    >
                      <option value='zh-CN'>简体中文</option>
                      <option value='en'>English</option>
                    </Select>
                  </label>
                  <label>
                    {t('时区', 'Time zone')}
                    <Select
                      name='timezone'
                      value={zone}
                      onChange={e => setZone(e.target.value)}
                    >
                      {['UTC', ...Intl.supportedValuesOf('timeZone')].map(v => (
                        <option key={v}>{v}</option>
                      ))}
                    </Select>
                  </label>
                </div>
              </details>
              <label className='row'>
                <input
                  type='checkbox'
                  checked={sample}
                  onChange={e => setSample(e.target.checked)}
                />
                {t('添加一篇示例草稿', 'Add a sample draft')}
              </label>
            </>
          )}
          <label>
            {t('用户名', 'Username')}
            <input
              name='username'
              required
              maxLength={72}
              autoComplete='username'
            />
          </label>
          {reset && (
            <label>
              {t('恢复码', 'Recovery code')}
              <input name='code' type='password' autoComplete='off' required />
            </label>
          )}
          <label>
            {reset ? t('新密码', 'New password') : t('密码', 'Password')}
            <input
              name='password'
              type='password'
              minLength={12}
              required
              autoComplete={
                setup || reset ? 'new-password' : 'current-password'
              }
              placeholder={
                setup || reset
                  ? t('至少 12 个字符', 'At least 12 characters')
                  : undefined
              }
            />
          </label>
          {(setup || reset) && (
            <label>
              {t('确认密码', 'Confirm password')}
              <input
                name='confirmation'
                type='password'
                required
                autoComplete='new-password'
              />
            </label>
          )}
          {error && <p role='alert'>{error}</p>}
          <button className='primary' disabled={busy}>
            {busy
              ? t('验证中…', 'Verifying…')
              : reset
                ? t('重设密码', 'Reset password')
                : setup
                  ? t('创建博客', 'Create blog')
                  : t('登录', 'Sign in')}
          </button>
          {!setup && (
            <button
              type='button'
              disabled={busy}
              onClick={() => {
                setError('')
                setReset(!reset)
              }}
            >
              {reset
                ? t('返回登录', 'Back to sign in')
                : t('使用恢复码', 'Use recovery code')}
            </button>
          )}
        </form>
      )}
    </main>
  )
}
