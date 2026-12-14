import { useState, type FormEvent } from 'react'
import { Logo, words, Theme } from '../shared/ui'
import type { Locale } from '../shared/content'
import { api, explain } from './api'
import { deriveReaderKey } from '../shared/reader-key'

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
  const [reset, setReset] = useState(false)
  const [sample, setSample] = useState(false)
  const [locale, setLocale] = useState(lang)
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
        const message = await enroll(name, secret, {
          setup_key: info.setup_key,
        })
        const keys = sample
          ? {
              zh_cn: await deriveReaderKey('river-2036', crypto.randomUUID()),
              en: await deriveReaderKey('river-2036', crypto.randomUUID()),
            }
          : undefined
        await api('auth/setup', 'POST', {
          ...info,
          username: name,
          message,
          sample: keys,
        })
      }
      await api('auth/verify', 'POST', await prove(name, secret))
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
      <form key={String(reset)} onSubmit={submit} className='stack'>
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
            <label>
              {t('初始化密钥', 'Setup key')}
              <input
                name='setup_key'
                type='password'
                autoComplete='off'
                required
              />
            </label>
            <label>
              {t('初始内容', 'Initial content')}
              <select
                value={sample ? 'sample' : 'empty'}
                onChange={e => setSample(e.target.value === 'sample')}
              >
                <option value='empty'>{t('空白站点', 'Empty site')}</option>
                <option value='sample'>
                  {t(
                    '候鸟来信（双语示例）',
                    'Letters from Migratory Birds (bilingual sample)'
                  )}
                </option>
              </select>
              {sample && (
                <small>
                  {t(
                    '创建后示例文章将公开发布。',
                    'Sample posts will be public when you create the site.'
                  )}
                </small>
              )}
            </label>
            <div className='pair'>
              <label>
                {t('站点名称', 'Site name')}
                <input
                  name='name'
                  required
                  maxLength={80}
                  defaultValue={
                    sample
                      ? locale === 'en'
                        ? 'Letters from Migratory Birds'
                        : '候鸟来信'
                      : ''
                  }
                />
              </label>
              <label>
                {t('作者', 'Author')}
                <input
                  name='author'
                  required
                  maxLength={80}
                  defaultValue={
                    sample ? (locale === 'en' ? 'Lin Du' : '林渡') : ''
                  }
                />
              </label>
            </div>
            <div className='pair'>
              <label>
                {t('默认语言', 'Default language')}
                <select
                  name='locale'
                  defaultValue={lang}
                  onChange={e => setLocale(e.target.value as Locale)}
                >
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
            autoComplete={setup || reset ? 'new-password' : 'current-password'}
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
    </main>
  )
}
