import { useState } from 'react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { api, explain } from './api'
import { PageList } from './pager'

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
    <section className='account flex flex-col gap-[17px] mt-6.5'>
      <div className='flex items-center gap-2.5 flex-wrap justify-between'>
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
            <div className='flex flex-col gap-[17px]' key={image.id}>
              <div className='flex items-center gap-2.5 flex-wrap justify-between'>
                {image.name ? (
                  <a
                    className='media-cleanup__name flex-1 wrap-anywhere text-accent'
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
                  className='button button--danger'
                  disabled={busy}
                  onClick={() => select(image.id)}
                >
                  {t('删除', 'Delete')}
                </button>
              </div>
              {selected === image.id && (
                <div className='flex flex-col gap-[17px]'>
                  <small>
                    {t(
                      '删除后无法恢复，请先检查未同步的草稿。',
                      'Deletion is permanent. Check unsynced drafts first.'
                    )}
                  </small>
                  <div className='flex items-center gap-2.5 flex-wrap'>
                    <button
                      className='button button--secondary button--danger'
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
