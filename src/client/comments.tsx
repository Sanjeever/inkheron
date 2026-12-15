import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import type { Locale } from '../shared/content'
import type { CommentRow } from '../shared/comments'
import { words } from '../shared/ui'
import { api, explain } from './api'

export default function Comments({
  lang,
  id,
  timezone,
  siteKey,
  initial,
}: {
  lang: Locale
  id: string
  timezone: string
  siteKey?: string
  initial: CommentRow[]
}) {
  const t = words(lang)
  const [rows, list] = useState(initial)
  const [offset, setOffset] = useState(0)
  const [writing, write] = useState(false)
  const [parent, reply] = useState<CommentRow>()
  const [error, fail] = useState('')
  const [pending, sent] = useState(false)
  const [busy, set] = useState(false)
  const nameField = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (writing) nameField.current?.focus()
  }, [writing])
  const widget = useRef<HTMLDivElement>(null)
  const turnstile = useRef<{ reset: () => void; remove: () => void } | null>(
    null
  )
  const path = 'comments/' + id
  useEffect(() => {
    if (!writing || !siteKey) return
    const script = document.createElement('script')
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload = () => {
      if (!widget.current) return
      const client = (
        window as unknown as {
          turnstile: {
            render: (el: HTMLElement, options: object) => string
            reset: (id: string) => void
            remove: (id: string) => void
          }
        }
      ).turnstile
      const token = client.render(widget.current, {
        sitekey: siteKey,
        action: 'comment',
        size: 'flexible',
        language: lang.toLowerCase(),
      })
      turnstile.current = {
        reset: () => client.reset(token),
        remove: () => client.remove(token),
      }
    }
    script.onerror = () => fail(explain(lang, new Error('challenge')))
    document.head.appendChild(script)
    return () => {
      script.onload = null
      turnstile.current?.remove()
      turnstile.current = null
      script.remove()
    }
  }, [siteKey, lang, writing])
  async function page(next: number) {
    set(true)
    fail('')
    try {
      list(await api<CommentRow[]>(path + '?offset=' + next))
      setOffset(next)
      document.getElementById('comments')?.scrollIntoView()
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  function compose(comment?: CommentRow) {
    reply(comment)
    sent(false)
    write(true)
  }
  return (
    <section
      className='discussion'
      id='comments'
      aria-labelledby='discussion-heading'
    >
      <div className='row between'>
        <h2 id='discussion-heading'>{t('评论', 'Comments')}</h2>
        <button
          disabled={busy}
          aria-expanded={writing}
          onClick={() => (writing ? write(false) : compose())}
        >
          {writing ? t('收起', 'Collapse') : t('写评论', 'Write a comment')}
        </button>
      </div>
      {error && <p role='alert'>{error}</p>}
      {pending && (
        <small role='status'>{t('等待审核', 'Awaiting moderation')}</small>
      )}
      <form
        hidden={!writing}
        className='stack'
        onSubmit={async e => {
          e.preventDefault()
          const form = e.currentTarget
          const fields = new FormData(form)
          set(true)
          sent(false)
          fail('')
          try {
            await api(path, 'POST', {
              name: fields.get('name'),
              body: fields.get('body'),
              parent_id: parent?.id ?? null,
              challenge: fields.get('cf-turnstile-response') ?? undefined,
            })
            form.reset()
            sent(true)
            reply(undefined)
            write(false)
          } catch (e) {
            fail(explain(lang, e))
          } finally {
            turnstile.current?.reset()
            set(false)
          }
        }}
      >
        <label>
          {t('昵称', 'Name')}
          <input ref={nameField} required name='name' maxLength={64} />
        </label>
        {parent && (
          <button type='button' onClick={() => reply(undefined)}>
            {t('取消回复', 'Cancel reply')} · {parent.name}
          </button>
        )}
        <label>
          {t('评论', 'Comment')}
          <textarea required name='body' maxLength={2000} />
        </label>
        {siteKey && <div ref={widget} />}
        <button className='primary' disabled={busy}>
          {t('提交评论', 'Submit comment')}
        </button>
      </form>
      {rows.slice(0, 20).map(c => (
        <div key={c.id} className='lineItem'>
          <div className='row wrap'>
            <strong>{c.name}</strong>{' '}
            {c.author === 1 && <small>{t('作者', 'Author')}</small>}
            {c.parent_name && (
              <small>
                {t('回复 ', 'Replying to ')}
                {c.parent_name}
              </small>
            )}
            <time dateTime={new Date(c.created_at).toISOString()}>
              {new Date(c.created_at).toLocaleDateString(lang, {
                timeZone: timezone,
              })}
            </time>
          </div>
          <p>{c.body}</p>
          <button onClick={() => compose(c)}>{t('回复', 'Reply')}</button>
        </div>
      ))}
      <div className='row between'>
        {offset > 0 && (
          <button disabled={busy} onClick={() => page(offset - 20)}>
            {t('上一页', 'Previous')}
          </button>
        )}
        {rows.length > 20 && (
          <button disabled={busy} onClick={() => page(offset + 20)}>
            {t('下一页', 'Next')}
          </button>
        )}
      </div>
    </section>
  )
}
