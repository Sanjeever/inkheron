import { useState, type FormEvent } from 'react'
import { Logo, words, Theme } from '../shared/ui'
import type { Locale } from '../shared/content'
import { api, explain } from './api'

async function authenticate(
  username: string,
  password: string,
  info?: Record<string, FormDataEntryValue>
) {
  const { client, ready } = await import('@serenity-kit/opaque')
  await ready
  if (info) {
    const start = client.startRegistration({ password })
    const { response } = await api<{ response: string }>(
      'auth/register',
      'POST',
      {
        username,
        setup_key: info.setup_key,
        message: start.registrationRequest,
      }
    )
    const { registrationRecord } = client.finishRegistration({
      clientRegistrationState: start.clientRegistrationState,
      registrationResponse: response,
      password,
    })
    await api('auth/setup', 'POST', {
      ...info,
      username,
      message: registrationRecord,
    })
  }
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
  await api('auth/verify', 'POST', { id, message: result.finishLoginRequest })
}

export function Login({
  lang,
  setup,
  toggle,
  done,
}: {
  lang: Locale
  setup: boolean
  toggle: () => void
  done: () => void
}) {
  const t = words(lang)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { username, password, confirmation, ...info } = Object.fromEntries(
      new FormData(event.currentTarget)
    )
    if (setup && confirmation !== password)
      return setError(t('两次输入的密码不一致。', 'Passwords do not match.'))
    setBusy(true)
    setError('')
    try {
      await authenticate(
        String(username).trim(),
        String(password),
        setup ? info : undefined
      )
      done()
    } catch (e) {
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
      <form onSubmit={submit} className='stack'>
        <Logo />
        <h1>
          {setup ? t('创建博客', 'Set up your blog') : t('登录', 'Sign in')}
        </h1>
        {setup && (
          <>
            <label>
              {t('初始化密钥', 'Setup key')}
              <input
                name='setup_key'
                type='password'
                autoComplete='off'
                required
              />
            </label>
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
            <div className='pair'>
              <label>
                {t('默认语言', 'Default language')}
                <select name='locale' defaultValue={lang}>
                  <option value='zh-CN'>简体中文</option>
                  <option value='en'>English</option>
                </select>
              </label>
              <label>
                {t('时区', 'Time zone')}
                <select
                  name='timezone'
                  defaultValue={
                    Intl.DateTimeFormat().resolvedOptions().timeZone
                  }
                >
                  {['UTC', ...Intl.supportedValuesOf('timeZone')].map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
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
        <label>
          {t('密码', 'Password')}
          <input
            name='password'
            type='password'
            minLength={12}
            required
            autoComplete={setup ? 'new-password' : 'current-password'}
            placeholder={
              setup ? t('至少 12 个字符', 'At least 12 characters') : undefined
            }
          />
        </label>
        {setup && (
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
            : setup
              ? t('创建博客', 'Create blog')
              : t('登录', 'Sign in')}
        </button>
      </form>
    </main>
  )
}
