import { useState, useEffect, type FormEvent } from 'react'
import { words } from '../shared/ui'
import type { Locale } from '../shared/content'
import { api, explain } from './api'

export function BackupPanel({
  lang,
  empty,
  refresh,
}: {
  lang: Locale
  empty: boolean
  refresh: () => Promise<void>
}) {
  const t = words(lang)
  const [mode, choose] = useState<'export' | 'restore' | 'markdown'>()
  const [progress, show] = useState('')
  const [error, fail] = useState('')
  const [done, finish] = useState('')
  const [pending, setPending] = useState<{ batch: string }[]>([])
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (!progress)
      api<{ batch: string }[]>('backup/pending')
        .then(setPending)
        .catch(e => fail(explain(lang, e)))
  }, [progress, lang])
  async function discard() {
    show(t('清理中…', 'Clearing…'))
    fail('')
    try {
      for (const { batch } of pending) await api('backup/' + batch, 'DELETE')
      setPending([])
    } catch (error) {
      fail(explain(lang, error))
    } finally {
      setConfirm(false)
      show('')
    }
  }
  const restore = mode === 'restore'
  const markdown = mode === 'markdown'
  const portable = t('导出文稿和图片', 'Export writing and images')
  const save = t('下载加密备份', 'Download encrypted backup')
  const load = t('恢复备份', 'Restore backup')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const password = String(fields.get('password') ?? '')
    if (mode === 'export' && password !== fields.get('confirmation'))
      return fail(t('两次输入的密码不一致。', 'Passwords do not match.'))
    fail('')
    show(t('处理中…', 'Working…'))
    const update = (n: number, total: number) => show(n + ' / ' + total)
    try {
      const archive = await import('./archive')
      if (restore) {
        const file = fields.get('archive')
        if (!(file instanceof File)) throw new Error('archive')
        await archive.restoreSite(file, password, update)
        await refresh()
      } else if (markdown) await archive.exportMarkdown(update)
      else await archive.exportSite(password, update)
      finish(restore ? t('已恢复', 'Restored') : t('已导出', 'Exported'))
      choose(undefined)
    } catch (error) {
      fail(explain(lang, error))
    } finally {
      show('')
    }
  }
  return (
    <section className='account flex flex-col gap-[17px]'>
      {!mode && !confirm && (
        <button
          className='flex min-h-8 items-center gap-2.5 self-start text-accent'
          onClick={() => {
            choose('markdown')
            finish('')
          }}
        >
          {portable}
        </button>
      )}
      {!markdown && (
        <div className='flex items-center gap-2.5 flex-wrap justify-between'>
          <h2>{t('全站备份', 'Site backup')}</h2>
          {!mode && !confirm && (
            <div className='flex items-center gap-2.5 flex-wrap'>
              <button
                onClick={() => {
                  choose('export')
                  finish('')
                }}
              >
                {save}
              </button>
              {empty && (
                <button
                  onClick={() => {
                    choose('restore')
                    finish('')
                  }}
                >
                  {load}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {done && <small role='status'>{done}</small>}
      {!mode && pending.length > 0 && (
        <div className='flex flex-col gap-[17px]'>
          {!confirm ? (
            <button
              className='button button--secondary'
              onClick={() => setConfirm(true)}
            >
              {t('清理未完成的恢复', 'Clear incomplete restores')}
            </button>
          ) : (
            <>
              <small>
                {t(
                  '将删除所有未完成恢复的暂存数据和图片。',
                  'This deletes staged data and images from all incomplete restores.'
                )}
              </small>
              <div className='flex items-center gap-2.5 flex-wrap'>
                <button
                  className='button button--secondary'
                  disabled={!!progress}
                  onClick={discard}
                >
                  {progress || t('确认清理', 'Confirm cleanup')}
                </button>
                <button disabled={!!progress} onClick={() => setConfirm(false)}>
                  {t('取消', 'Cancel')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {!mode && error && <p role='alert'>{error}</p>}
      {mode && (
        <form className='flex flex-col gap-3.5' onSubmit={submit}>
          {markdown ? (
            <small>
              {t(
                'ZIP 未加密，包含最新同步的 Markdown 文稿、私密内容、回收站和所有图片。恢复历史版本和站点设置需要全站备份。',
                'This unencrypted ZIP includes the latest synced Markdown files, private writing, trash and all images. Use a site backup to restore revisions and settings.'
              )}
            </small>
          ) : (
            <>
              {restore && (
                <label>
                  {t('备份文件', 'Backup file')}
                  <input name='archive' type='file' accept='.zip' required />
                </label>
              )}
              <label>
                {t('备份密码', 'Backup password')}
                <input
                  name='password'
                  type='password'
                  minLength={12}
                  required
                  autoComplete='off'
                  placeholder={t('至少 12 个字符', 'At least 12 characters')}
                />
              </label>
              {!restore && (
                <label>
                  {t('确认备份密码', 'Confirm backup password')}
                  <input
                    name='confirmation'
                    type='password'
                    required
                    autoComplete='off'
                  />
                </label>
              )}
              <small>
                {restore
                  ? t(
                      '将恢复站点设置和内容，保留当前管理员。',
                      'Restore settings and content. Keep the current administrator.'
                    )
                  : t(
                      '包含已同步的文稿、历史版本、图片、旧链接和站点设置。请单独保管密码，在空站点恢复。',
                      'Includes synced writing, revisions, images, redirects and settings. Keep the password separately. Restore to an empty site.'
                    )}
              </small>
            </>
          )}
          {error && <p role='alert'>{error}</p>}
          <div className='flex items-center gap-2.5 flex-wrap'>
            <button className='button button--primary' disabled={!!progress}>
              {progress || (markdown ? portable : restore ? load : save)}
            </button>
            <button
              type='button'
              disabled={!!progress}
              onClick={() => {
                choose(undefined)
                fail('')
              }}
            >
              {t('取消', 'Cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
