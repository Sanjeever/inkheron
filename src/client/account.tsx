import { useEffect, useState, type FormEvent } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'
import { enroll, prove } from './login'
import { PageList } from './pager'

type Session = {
  device_id: string
  browser: string | null
  expires: number
  is_current: number
}
type Profile = { username: string; has_code: number; sessions: Session[] }

export function Account({
  lang,
  signedOut,
}: {
  lang: Locale
  signedOut: () => void
}) {
  const t = words(lang)
  const [profile, setProfile] = useState<Profile>()
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, select] = useState<'password' | 'recovery'>()
  function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    action()
      .catch(e => setError(explain(lang, e)))
      .finally(() => setBusy(false))
  }
  const refresh = async () => setProfile(await api<Profile>('auth/account'))
  useEffect(() => run(refresh), [])
  const revoke = (device_id: string | null) =>
    run(async () => {
      await api('auth/revoke', 'POST', { device_id })
      await refresh()
    })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile || !mode) return
    const form = new FormData(event.currentTarget)
    const next = String(form.get('next'))
    if (mode === 'password' && next !== form.get('confirmation'))
      return setError(t('两次输入的密码不一致。', 'Passwords do not match.'))
    run(async () => {
      const proof = await prove(profile.username, String(form.get('current')))
      if (mode === 'password') {
        const record = await enroll(profile.username, next, {})
        await api('auth/verify', 'POST', { ...proof, operation: mode, record })
        signedOut()
      } else {
        const result = await api<{ code: string }>('auth/verify', 'POST', {
          ...proof,
          operation: mode,
        })
        setCode(result.code)
        select(undefined)
        setProfile({ ...profile, has_code: 1 })
      }
    })
  }
  const password = t('修改密码', 'Change password')
  const generate = profile?.has_code
    ? t('更换恢复码', 'Replace recovery code')
    : t('生成恢复码', 'Generate recovery code')
  return (
    <section className='account stack'>
      <h2>{t('账户安全', 'Account security')}</h2>
      {profile && (
        <>
          <div className='row between'>
            <strong>{profile.username}</strong>
            {!code && !mode && (
              <div className='row'>
                <button disabled={busy} onClick={() => select('password')}>
                  {password}
                </button>
                <button disabled={busy} onClick={() => select('recovery')}>
                  {generate}
                </button>
              </div>
            )}
          </div>
          {mode && (
            <form className='stack' onSubmit={submit}>
              <label>
                {t('当前密码', 'Current password')}
                <input
                  type='password'
                  autoComplete='current-password'
                  name='current'
                  required
                />
              </label>
              {mode === 'password' && (
                <>
                  <label>
                    {t('新密码', 'New password')}
                    <input
                      type='password'
                      autoComplete='new-password'
                      name='next'
                      minLength={12}
                      placeholder={t(
                        '至少 12 个字符',
                        'At least 12 characters'
                      )}
                      required
                    />
                  </label>
                  <label>
                    {t('确认密码', 'Confirm password')}
                    <input
                      type='password'
                      autoComplete='new-password'
                      name='confirmation'
                      required
                    />
                  </label>
                  <small>
                    {t(
                      '修改后所有设备会退出登录，原恢复码失效。',
                      'Changing your password signs out all devices and invalidates the recovery code.'
                    )}
                  </small>
                </>
              )}
              {mode === 'recovery' && !!profile.has_code && (
                <small>
                  {t(
                    '更换后原恢复码失效。',
                    'This replaces your existing recovery code.'
                  )}
                </small>
              )}
              <div className='row'>
                <button disabled={busy} className='primary'>
                  {mode === 'password' ? password : generate}
                </button>
                <button
                  disabled={busy}
                  type='button'
                  onClick={() => {
                    select(undefined)
                    setError('')
                  }}
                >
                  {t('取消', 'Cancel')}
                </button>
              </div>
            </form>
          )}
          {code && (
            <div className='stack'>
              <label>
                {t('一次性恢复码', 'One-time recovery code')}
                <input
                  readOnly
                  value={code}
                  autoComplete='off'
                  onFocus={e => e.target.select()}
                />
              </label>
              <small>
                {t(
                  '此码仅显示一次，请离线保存。',
                  'Save this code offline. It is shown once.'
                )}
              </small>
              <button className='secondary' onClick={() => setCode('')}>
                {t('已保存', 'I saved the code')}
              </button>
            </div>
          )}
          {!mode && !code && (
            <>
              <div className='row between'>
                <h2>{t('登录设备', 'Sessions')}</h2>
                {profile.sessions.length > 1 && (
                  <button disabled={busy} onClick={() => revoke(null)}>
                    {t('退出其他设备', 'Sign out other devices')}
                  </button>
                )}
              </div>
              <PageList
                rows={profile.sessions}
                lang={lang}
                rowHeight={50}
                reserved={404}
                render={s => (
                  <div key={s.device_id} className='row between'>
                    <div>
                      {s.browser ?? t('浏览器', 'Browser')}
                      <small>
                        {' '}
                        · {t('到期', 'Expires')}{' '}
                        {new Date(s.expires).toLocaleDateString(lang)}
                      </small>
                    </div>
                    {s.is_current ? (
                      <small>{t('当前设备', 'This device')}</small>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => revoke(s.device_id)}
                      >
                        {t('退出', 'Revoke')}
                      </button>
                    )}
                  </div>
                )}
              />
            </>
          )}
        </>
      )}
      {error && <p role='alert'>{error}</p>}
    </section>
  )
}

type ImageItem = { id: string; name: string | null; size: number }
export function UnusedImages({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [images, setImages] = useState<ImageItem[]>()
  const [selected, select] = useState('')
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  async function scan(remove?: string) {
    lock(true)
    fail('')
    try {
      if (remove) await api('media/' + remove, 'DELETE')
      select('')
      setImages(await api<ImageItem[]>('media'))
    } catch (error) {
      fail(explain(lang, error))
    } finally {
      lock(false)
    }
  }
  return (
    <section className='stack account'>
      <div className='row between'>
        <h2>{t('未引用的图片', 'Unused images')}</h2>
        <button disabled={busy} onClick={() => scan()}>
          {t('扫描', 'Scan')}
        </button>
      </div>
      {error && <p role='alert'>{error}</p>}
      {images?.length === 0 && (
        <small>{t('没有未引用的图片', 'No unused images')}</small>
      )}
      {images && (
        <PageList
          lang={lang}
          rows={images}
          rowHeight={52}
          reserved={306}
          render={image => (
            <div className='stack' key={image.id}>
              <div className='row between'>
                {image.name ? (
                  <a
                    className='mediaName'
                    href={'/media/' + image.id}
                    target='_blank'
                    rel='noreferrer'
                  >
                    {image.name} · {Math.ceil(image.size / 1024)} KB
                  </a>
                ) : (
                  <small>{t('等待删除', 'Pending deletion')}</small>
                )}
                <button
                  className='danger'
                  disabled={busy}
                  onClick={() => select(image.id)}
                >
                  {t('删除', 'Delete')}
                </button>
              </div>
              {selected === image.id && (
                <div className='stack'>
                  <small>
                    {t(
                      '删除后无法恢复，请先检查未同步的草稿。',
                      'Deletion is permanent. Check unsynced drafts first.'
                    )}
                  </small>
                  <div className='row'>
                    <button
                      className='secondary danger'
                      disabled={busy}
                      onClick={() => scan(image.id)}
                    >
                      {t('永久删除', 'Delete permanently')}
                    </button>
                    <button disabled={busy} onClick={() => select('')}>
                      {t('取消', 'Cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        />
      )}
    </section>
  )
}
