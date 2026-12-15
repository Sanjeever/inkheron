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
  const portable = t('导出 Markdown 和图片', 'Export Markdown and images')
  const save = t('导出备份', 'Export backup')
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
    <section className='stack account'>
      {!mode && !confirm && (
        <button
          className='row'
          onClick={() => {
            choose('markdown')
            finish('')
          }}
        >
          {portable}
        </button>
      )}
      {!markdown && (
        <div className='row between'>
          <h2>{t('全站备份', 'Site backup')}</h2>
          {!mode && !confirm && (
            <div className='row'>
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
        <div className='stack'>
          {!confirm ? (
            <button className='secondary' onClick={() => setConfirm(true)}>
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
              <div className='row'>
                <button
                  className='secondary'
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
        <form className='stack' onSubmit={submit}>
          {markdown ? (
            <small>
              {t(
                'ZIP 未加密，包含已同步的私人内容、草稿、回收站和所有图片。请妥善保管。',
                'This unencrypted ZIP includes synced private content, drafts, trash and all images. Keep it private.'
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
                      '请单独保管密码。恢复需要空站点，且不包含未同步的本地草稿。',
                      'Keep the password separately. Restore requires an empty site. Unsynced drafts are excluded.'
                    )}
              </small>
            </>
          )}
          {error && <p role='alert'>{error}</p>}
          <div className='row'>
            <button className='primary' disabled={!!progress}>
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
