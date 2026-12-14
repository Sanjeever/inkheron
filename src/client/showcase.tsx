import { useState, useEffect } from 'react'
import { api, explain } from './api'
import { labels, sections } from '../shared/paths'
import { words } from '../shared/ui'
import type { Locale } from '../shared/content'
import type { Showcase } from '../shared/showcase'
import Library, { Pager } from './library'
export default function Manage({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [kind, choose] = useState<Showcase['kind']>('projects')
  const [locale, language] = useState<Locale>(lang)
  const [data, load] = useState<{ enabled: boolean; rows: Showcase[] }>()
  const [item, edit] = useState<Showcase>()
  const [images, browse] = useState(false)
  const [offset, page] = useState(0)
  const [busy, set] = useState(false)
  const [error, fail] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    load(undefined)
    edit(undefined)
    browse(false)
    api<NonNullable<typeof data>>(
      'showcase?' +
        new URLSearchParams({ kind, locale, offset: String(offset) })
    )
      .then(d => {
        if (active) load(d)
      })
      .catch(e => fail(explain(lang, e)))
    return () => {
      active = false
    }
  }, [locale, kind, offset, version, lang])
  async function run(method: string, value?: unknown, id = '') {
    set(true)
    fail('')
    try {
      await api('showcase' + id, method, value)
      refresh(v => v + 1)
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  return (
    <section className='stack discussion'>
      <fieldset className='row wrap filters' disabled={busy || !!item}>
        <select
          aria-label={t('扩展', 'Extension')}
          value={kind}
          onChange={e => {
            choose(e.target.value as Showcase['kind'])
            page(0)
          }}
        >
          {Object.keys(sections).map(k => (
            <option key={k} value={k}>
              {labels(lang)[k as Showcase['kind']]}
            </option>
          ))}
        </select>
        <select
          aria-label={t('语言', 'Language')}
          value={locale}
          onChange={e => {
            language(e.target.value as Locale)
            page(0)
          }}
        >
          <option value='en'>English</option>
          <option value='zh-CN'>简体中文</option>
        </select>
        {data && (
          <label className='row'>
            <input
              type='checkbox'
              checked={data.enabled}
              onChange={e => run('POST', { kind, enabled: e.target.checked })}
            />
            {t('启用', 'Enable')}
          </label>
        )}
        <button
          className='secondary'
          onClick={() =>
            edit({
              id: crypto.randomUUID(),
              kind,
              locale,
              title: '',
              description: '',
              position: 0,
              image_id: null,
              visible: 0,
              links: [],
            })
          }
        >
          {t('添加', 'Add')}
        </button>
      </fieldset>
      {error && <p role='alert'>{error}</p>}
      {item ? (
        <>
          <form
            className='stack'
            onSubmit={e => {
              e.preventDefault()
              void run('PUT', item)
            }}
          >
            <label>
              {kind === 'profile' ? t('姓名', 'Name') : t('标题', 'Title')}
              <input
                required
                maxLength={160}
                value={item.title}
                onChange={e => edit({ ...item, title: e.target.value })}
              />
            </label>
            <label>
              {kind === 'albums'
                ? t('艺人和年份', 'Artist and year')
                : t('简介', 'Description')}
              <textarea
                maxLength={4000}
                value={item.description}
                onChange={e => edit({ ...item, description: e.target.value })}
              />
            </label>
            {item.links.map((link, i) => (
              <div className='row' key={i}>
                <input
                  aria-label={t('链接名称', 'Link label')}
                  placeholder={t('名称', 'Label')}
                  required
                  maxLength={60}
                  value={link.name}
                  onChange={e =>
                    edit({
                      ...item,
                      links: item.links.map((l, n) =>
                        n === i ? { ...l, name: e.target.value } : l
                      ),
                    })
                  }
                />
                <input
                  aria-label='URL'
                  type='url'
                  placeholder='https://'
                  required
                  value={link.url}
                  onChange={e =>
                    edit({
                      ...item,
                      links: item.links.map((l, n) =>
                        n === i ? { ...l, url: e.target.value } : l
                      ),
                    })
                  }
                />
                <button
                  type='button'
                  onClick={() =>
                    edit({
                      ...item,
                      links: item.links.filter((_, n) => n !== i),
                    })
                  }
                >
                  {t('移除', 'Remove')}
                </button>
              </div>
            ))}
            <button
              type='button'
              disabled={item.links.length >= 12}
              onClick={() =>
                edit({ ...item, links: [...item.links, { name: '', url: '' }] })
              }
            >
              {t('添加链接', 'Add link')}
            </button>
            {item.image_id && (
              <>
                <img
                  className='fullImage'
                  alt=''
                  src={'/media/' + item.image_id}
                />
                <button
                  type='button'
                  onClick={() => edit({ ...item, image_id: null })}
                >
                  {t('移除图片', 'Remove image')}
                </button>
              </>
            )}
            <button type='button' onClick={() => browse(!images)}>
              {t('选择图片', 'Choose image')}
            </button>
            <label>
              {t('顺序', 'Order')}
              <input
                type='number'
                min='0'
                max='99999'
                value={item.position}
                onChange={e =>
                  edit({ ...item, position: Number(e.target.value) })
                }
              />
            </label>
            <label className='row'>
              <input
                type='checkbox'
                checked={!!item.visible}
                onChange={e =>
                  edit({ ...item, visible: e.target.checked ? 1 : 0 })
                }
              />
              {t('公开展示', 'Public')}
            </label>
            <button disabled={busy} className='primary'>
              {t('保存', 'Save')}
            </button>
            <button
              type='button'
              onClick={() => {
                edit(undefined)
                browse(false)
              }}
            >
              {t('取消', 'Cancel')}
            </button>
          </form>
          {images && (
            <Library
              lang={lang}
              choose={img => {
                edit({ ...item, image_id: img.id })
                browse(false)
              }}
            />
          )}
        </>
      ) : (
        <>
          {data?.rows.slice(0, 20).map(row => (
            <div key={row.id} className='entry'>
              <button className='entryTitle' onClick={() => edit(row)}>
                {row.title}
              </button>
              <small>
                {row.visible ? t('公开', 'Public') : t('隐藏', 'Hidden')}
              </small>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(t('永久删除此条目？', 'Permanently delete entry?'))
                  )
                    void run('DELETE', undefined, '/' + row.id)
                }}
              >
                {t('删除', 'Delete')}
              </button>
            </div>
          ))}
          <Pager
            lang={lang}
            offset={offset}
            set={page}
            more={(data?.rows.length ?? 0) > 20}
          />
        </>
      )}
    </section>
  )
}
