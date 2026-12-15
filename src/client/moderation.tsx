import { useEffect, useState } from 'react'
import type { Locale } from '../shared/content'
import type { ModerationRow } from '../shared/comments'
import { words } from '../shared/ui'
import { Pager, usePager } from './pager'
import { api, explain } from './api'

export function Moderation({
  lang,
  configured,
}: {
  lang: Locale
  configured: () => Promise<void>
}) {
  const t = words(lang)
  const [filter, choose] = useState('pending')
  const inbox = filter === 'inbox' || filter === 'unread'
  const { offset, page, size } = usePager(148, 310, 414)
  const [error, fail] = useState('')
  const [version, refresh] = useState(0)
  const [reply, respond] = useState('')
  const [busy, set] = useState(false)
  const [data, load] = useState<{ enabled: boolean; rows: ModerationRow[] }>()
  const rows = data?.rows.slice(0, size) ?? []
  const labels = {
    pending: t('待审核', 'Pending'),
    approved: t('已批准', 'Approved'),
    spam: t('垃圾评论', 'Spam'),
    inbox: t('全部', 'All'),
    unread: t('未读', 'Unread'),
  }
  useEffect(() => {
    let active = true
    api<NonNullable<typeof data>>(
      'moderation?filter=' + filter + '&offset=' + offset
    )
      .then(d => {
        if (active) load(d)
      })
      .catch(e => {
        if (active) fail(explain(lang, e))
      })
    return () => {
      active = false
    }
  }, [filter, offset, lang, version])
  async function run(action: string, input: object) {
    set(true)
    fail('')
    try {
      await api('moderation', 'POST', { action, ...input })
      if (action === 'configure') await configured()
      refresh(n => n + 1)
      respond('')
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  return (
    <fieldset className='stack discussion' disabled={busy}>
      {data && (
        <label className='row'>
          <input
            type='checkbox'
            role='switch'
            checked={data.enabled}
            onChange={e => run('configure', { enabled: e.target.checked })}
          />
          {t('开启全站评论', 'Enable comments')}
        </label>
      )}
      <div className='row wrap sectionTabs'>
        {(['pending', 'unread', 'approved', 'spam', 'inbox'] as const).map(
          key => (
            <button
              aria-pressed={filter === key}
              key={key}
              onClick={() => {
                choose(key)
                page(0)
              }}
            >
              {labels[key]}
            </button>
          )
        )}
        {inbox && !!rows.length && (
          <button
            onClick={() =>
              run('mark', { read: true, ids: rows.map(c => c.id) })
            }
          >
            {t('本页全部已读', 'Mark page read')}
          </button>
        )}
      </div>
      {error && <p role='alert'>{error}</p>}
      {data && !rows.length && (
        <p className='empty'>{t('暂无记录', 'No entries')}</p>
      )}
      {rows.map(c => (
        <section className='lineItem stack' key={c.id}>
          <small className='row wrap commentMeta'>
            <span>
              {inbox && !c.read_at && labels.unread + ' · '}
              {c.title}
              {inbox && ' · ' + labels[c.state]}
            </span>
            <time dateTime={new Date(c.created_at).toISOString()}>
              {new Date(c.created_at).toLocaleString(lang, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
          </small>
          <p>
            <strong>
              {c.name} {c.author === 1 && t('作者', 'Author')}
            </strong>
            　{c.body}
          </p>
          <div className='row wrap commentActions'>
            {inbox && (
              <button
                onClick={() => run('mark', { read: !!c.read_at, ids: [c.id] })}
              >
                {c.read_at
                  ? t('标为未读', 'Mark unread')
                  : t('标为已读', 'Mark read')}
              </button>
            )}
            {c.state !== 'approved' ? (
              <button
                onClick={() => run('review', { id: c.id, state: 'approved' })}
              >
                {t('批准', 'Approve')}
              </button>
            ) : (
              <>
                <button onClick={() => respond(reply === c.id ? '' : c.id)}>
                  {t('回复', 'Reply')}
                </button>
                <button
                  onClick={() => run('review', { id: c.id, state: 'pending' })}
                >
                  {t('撤销批准', 'Unapprove')}
                </button>
              </>
            )}
            {c.state !== 'spam' && (
              <button
                onClick={() => run('review', { id: c.id, state: 'spam' })}
              >
                {t('标为垃圾', 'Mark spam')}
              </button>
            )}
            <button
              className='danger'
              onClick={() => {
                if (confirm(t('永久删除评论？', 'Permanently delete comment?')))
                  void run('delete', { id: c.id })
              }}
            >
              {t('删除', 'Delete')}
            </button>
          </div>
          {reply === c.id && (
            <form
              className='stack'
              onSubmit={e => {
                e.preventDefault()
                void run('reply', {
                  id: c.id,
                  body: new FormData(e.currentTarget).get('body'),
                })
              }}
            >
              <textarea
                aria-label={t('作者回复', 'Author reply')}
                required
                maxLength={2000}
                name='body'
              />
              <button className='primary'>{t('发布回复', 'Post reply')}</button>
            </form>
          )}
        </section>
      ))}
      <Pager
        lang={lang}
        offset={offset}
        set={page}
        size={size}
        more={(data?.rows.length ?? 0) > size}
      />
    </fieldset>
  )
}
