import { useEffect, useState } from 'react'
import { api, explain } from './api'
import { words } from '../shared/ui'
import type { Locale } from '../shared/content'
import { scope } from '../shared/tokens'
import { PageList } from './pager'
type Token = {
  id: string
  name: string
  scopes: string
  expires_at: number
  last_used_at: number | null
}
export function Tokens({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [secret, reveal] = useState('')
  const [tokens, show] = useState<Token[]>([])
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [canIssue, allow] = useState(false)
  const names = {
    'drafts:read': t('读取草稿', 'Read drafts'),
    'drafts:write': t('写入草稿', 'Write drafts'),
    publish: t('发布与撤回', 'Publish and withdraw'),
    'media:upload': t('上传图片', 'Upload images'),
  }
  async function run(change?: () => Promise<void>) {
    set(true)
    fail('')
    try {
      await change?.()
      show(await api<Token[]>('tokens'))
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  useEffect(() => {
    void run()
  }, [])
  return (
    <section className='stack account'>
      <h2>{t('API 令牌', 'API tokens')}</h2>
      {error && <p role='alert'>{error}</p>}
      {secret ? (
        <>
          <label>
            {t('令牌（仅显示一次）', 'Token (shown once)')}
            <input readOnly value={secret} onFocus={e => e.target.select()} />
          </label>
          <button className='secondary' onClick={() => reveal('')}>
            {t('关闭', 'Close')}
          </button>
        </>
      ) : (
        <details>
          <summary>{t('新建令牌', 'Create token')}</summary>
          <form
            className='stack'
            onChange={event =>
              allow(new FormData(event.currentTarget).has('scope'))
            }
            onSubmit={e => {
              e.preventDefault()
              const form = e.currentTarget
              const data = new FormData(form)
              void run(async () => {
                const result = await api<{ token: string }>('tokens', 'POST', {
                  name: data.get('name'),
                  days: Number(data.get('days')),
                  scopes: data.getAll('scope'),
                })
                reveal(result.token)
                allow(false)
              })
            }}
          >
            <div className='pair tokenFields'>
              <label>
                {t('令牌名称', 'Token name')}
                <input required maxLength={64} name='name' />
              </label>
              <label>
                {t('有效天数', 'Days valid')}
                <input
                  required
                  type='number'
                  min={1}
                  max={365}
                  name='days'
                  defaultValue={30}
                />
              </label>
            </div>
            <fieldset className='tokenScopes'>
              <legend>
                {t('权限范围（至少选择一项）', 'Scopes (select at least one)')}
              </legend>
              {scope.options.map(s => (
                <label className='row' key={s}>
                  <input type='checkbox' name='scope' value={s} />
                  {names[s]}
                </label>
              ))}
            </fieldset>
            <button className='primary' disabled={busy || !canIssue}>
              {t('生成令牌', 'Generate token')}
            </button>
          </form>
        </details>
      )}
      <PageList
        lang={lang}
        rows={tokens}
        rowHeight={124}
        reserved={330}
        render={row => (
          <div className='lineItem stack' key={row.id}>
            <div className='row between'>
              <strong>{row.name}</strong>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm(t('撤销令牌？', 'Revoke token?')))
                    void run(async () => {
                      await api('tokens/' + row.id, 'DELETE')
                      reveal('')
                    })
                }}
              >
                {t('撤销令牌', 'Revoke token')}
              </button>
            </div>
            <small>
              {scope.options
                .filter(s => row.scopes.split(',').includes(s))
                .map(s => names[s])
                .join(t('、', ', '))}{' '}
              · {t('到期 ', 'Expires ')}
              {new Date(row.expires_at).toLocaleString(lang)} ·{' '}
              {row.last_used_at
                ? t('最近使用 ', 'Last used ') +
                  new Date(row.last_used_at).toLocaleString(lang)
                : t('从未使用', 'Never used')}
            </small>
          </div>
        )}
      />
    </section>
  )
}
