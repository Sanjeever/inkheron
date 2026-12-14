import { useState, useEffect, useEffectEvent, useRef } from 'react'
import { ImagePlus, Link2, Plus } from 'lucide-react'
import { api, explain } from './api'
import { labels, sections } from '../shared/paths'
import { Select, words } from '../shared/ui'
import type { Locale } from '../shared/content'
import type { Showcase } from '../shared/showcase'
import Library from './library'
import { Pager, usePager } from './pager'
export default function Manage({ lang }: { lang: Locale }) {
  const t = words(lang)
  const [kind, choose] = useState<Showcase['kind']>('projects')
  const [locale, language] = useState<Locale>(lang)
  const [data, load] = useState<{ enabled: boolean; rows: Showcase[] }>()
  const [item, edit] = useState<Showcase>()
  const [images, browse] = useState(false)
  const { offset, page, size } = usePager(52, 240, 335)
  const [busy, set] = useState(false)
  const [error, fail] = useState('')
  const [version, refresh] = useState(0)
  const picker = useRef<HTMLDivElement>(null)
  const imageButton = useRef<HTMLButtonElement>(null)
  const report = useEffectEvent((e: unknown) => fail(explain(lang, e)))
  useEffect(() => {
    if (images) picker.current?.querySelector('button')?.focus()
    else imageButton.current?.focus()
  }, [images])
  useEffect(() => {
    let active = true
    fail('')
    load(undefined)
    api<NonNullable<typeof data>>(
      'showcase?' +
        new URLSearchParams({ kind, locale, offset: String(offset) })
    )
      .then(d => {
        if (active) {
          if (!d.rows.length && offset) page(offset - size)
          else load(d)
        }
      })
      .catch(e => {
        if (active) report(e)
      })
    return () => {
      active = false
    }
  }, [locale, kind, offset, version])
  async function run(method: string, value?: unknown, id = '') {
    set(true)
    fail('')
    try {
      await api('showcase' + id, method, value)
      edit(undefined)
      browse(false)
      refresh(v => v + 1)
    } catch (e) {
      fail(explain(lang, e))
    } finally {
      set(false)
    }
  }
  return (
    <section className='stack discussion'>
      <fieldset
        hidden={images}
        className='row wrap filters extensionFilters'
        disabled={busy || !!item}
      >
        <Select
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
        </Select>
        <Select
          aria-label={t('语言', 'Language')}
          value={locale}
          onChange={e => {
            language(e.target.value as Locale)
            page(0)
          }}
        >
          <option value='en'>English</option>
          <option value='zh-CN'>简体中文</option>
        </Select>
        <label className='row'>
          <input
            type='checkbox'
            role='switch'
            disabled={!data}
            checked={data?.enabled ?? false}
            onChange={e => run('POST', { kind, enabled: e.target.checked })}
          />
          {t('启用', 'Enable')}
        </label>
        <button
          className='primary'
          disabled={!data}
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
          <Plus size={16} />
          {t('添加', 'Add')}
        </button>
      </fieldset>
      {error && (
        <div className='row wrap'>
          <p role='alert'>{error}</p>
          {!data && (
            <button className='secondary' onClick={() => refresh(v => v + 1)}>
              {t('重试', 'Retry')}
            </button>
          )}
        </div>
      )}
      {item ? (
        <>
          <form
            hidden={images}
            className='stack extensionForm'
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
              <div className='extensionLink' key={i}>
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
            <div className='row wrap'>
              <button
                className='secondary'
                type='button'
                disabled={item.links.length >= 12}
                onClick={() =>
                  edit({
                    ...item,
                    links: [...item.links, { name: '', url: '' }],
                  })
                }
              >
                <Link2 size={16} />
                {t('添加链接', 'Add link')}
              </button>
              <button
                ref={imageButton}
                className='secondary'
                type='button'
                aria-expanded={images}
                onClick={() => browse(!images)}
              >
                <ImagePlus size={16} />
                {t('选择图片', 'Choose image')}
              </button>
            </div>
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
            <div className='pair'>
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
            </div>
            <div className='row'>
              <button disabled={busy} className='primary'>
                {t('保存', 'Save')}
              </button>
              <button
                type='button'
                disabled={busy}
                onClick={() => {
                  edit(undefined)
                  browse(false)
                  fail('')
                }}
              >
                {t('取消', 'Cancel')}
              </button>
            </div>
          </form>
          {images && (
            <div ref={picker}>
              <div className='row between'>
                <h2>{t('媒体库', 'Media')}</h2>
                <button onClick={() => browse(false)}>
                  {t('关闭', 'Close')}
                </button>
              </div>
              <Library
                lang={lang}
                choose={img => {
                  edit({ ...item, image_id: img.id })
                  browse(false)
                }}
              />
            </div>
          )}
        </>
      ) : (
        <>
          {!error && !data?.rows.length && (
            <p className='empty' role='status'>
              {data
                ? t('暂无内容', 'No entries yet')
                : t('加载中…', 'Loading…')}
            </p>
          )}
          {data?.rows.slice(0, size).map(row => (
            <div key={row.id} className='entry'>
              <button className='entryTitle' onClick={() => edit(row)}>
                {row.title}
              </button>
              <small>
                {row.visible ? t('公开', 'Public') : t('隐藏', 'Hidden')}
              </small>
              <button
                className='danger'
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
            size={size}
            more={(data?.rows.length ?? 0) > size}
          />
        </>
      )}
    </section>
  )
}
