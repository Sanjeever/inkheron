import { ArrowUp, ArrowDown, Plus, X } from 'lucide-react'
import type { Locale, MenuItem, MenuPage } from '../shared/content'
import { words, Select } from '../shared/ui'

export function NavigationFields({
  lang,
  pages,
  items,
  change,
}: {
  lang: Locale
  pages: MenuPage[]
  items: MenuItem[]
  change: (next: MenuItem[]) => void
}) {
  const t = words(lang)
  const byId = new Map(pages.map(page => [page.id, page]))
  const bilingual = pages.some(p => p.locale !== pages[0].locale)
  function move(i: number, dir: number) {
    const next = items.slice()
    next.splice(i + dir, 0, ...next.splice(i, 1))
    change(next)
  }
  return (
    <>
      {items.map((item, i) => {
        const page = 'page_id' in item ? byId.get(item.page_id) : undefined
        const title =
          page?.title ||
          ('label' in item ? item.label : '') ||
          t('未命名', 'Untitled')
        const update = (value: MenuItem) => change(items.with(i, value))
        return (
          <div
            className='flex flex-wrap items-center gap-2 border-b border-line pb-3'
            key={i}
          >
            {'page_id' in item ? (
              <label className='checkbox-field flex flex-1 items-center gap-2 wrap-anywhere'>
                <input
                  type='checkbox'
                  checked={!item.hidden}
                  onChange={e => update({ ...item, hidden: !e.target.checked })}
                />
                {title}
                {bilingual && <small>{page?.locale}</small>}
              </label>
            ) : (
              <>
                <input
                  aria-label={t('链接名称', 'Link name')}
                  className='flex-[1_1_100px] max-[671px]:basis-full'
                  placeholder={t('链接名称', 'Link name')}
                  required
                  maxLength={48}
                  value={item.label}
                  onChange={e => update({ ...item, label: e.target.value })}
                />
                <input
                  aria-label={t('网址', 'URL')}
                  type='url'
                  className='flex-[1_1_180px] max-[671px]:basis-full'
                  pattern='https?://.+'
                  required
                  maxLength={2048}
                  placeholder='https://'
                  value={item.url}
                  onChange={e => update({ ...item, url: e.target.value })}
                />
                <Select
                  aria-label={t('显示位置', 'Location')}
                  value={item.location}
                  onChange={e =>
                    update({
                      ...item,
                      location:
                        e.target.value === 'footer' ? 'footer' : 'header',
                    })
                  }
                >
                  <option value='header'>{t('主导航', 'Header')}</option>
                  <option value='footer'>{t('页脚', 'Footer')}</option>
                </Select>
              </>
            )}
            <div className='ml-auto flex items-center'>
              {(
                [
                  [-1, ArrowUp, t('上移', 'Move up')],
                  [1, ArrowDown, t('下移', 'Move down')],
                ] as const
              ).map(([dir, Icon, label]) => (
                <button
                  className='button button--icon'
                  key={dir}
                  type='button'
                  disabled={!items[i + dir]}
                  aria-label={label + ' ' + title}
                  title={label}
                  onClick={() => move(i, dir)}
                >
                  <Icon size={16} />
                </button>
              ))}
              {'url' in item && (
                <button
                  className='button button--icon'
                  type='button'
                  aria-label={t('删除链接', 'Remove link') + ' ' + title}
                  onClick={() =>
                    change(items.filter((_, index) => index !== i))
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )
      })}
      <div className='flex items-center gap-2.5'>
        <button
          type='button'
          className='button button--secondary'
          onClick={() =>
            change([...items, { label: '', url: '', location: 'header' }])
          }
        >
          <Plus size={16} />
          {t('添加外部链接', 'Add external link')}
        </button>
      </div>
    </>
  )
}
