import { useRef, useState } from 'react'
import { prepare, unpack } from './import-files'
import { FilePicker } from './file-picker'
import { PageList } from './pager'
import { api, explain } from './api'
import { words } from '../shared/ui'
import { pathFor, type Locale, type SiteInfo } from '../shared/content'
type Row = {
  path: string
  item?: ReturnType<typeof prepare>
  error?: string
  blocked?: boolean
  saved?: boolean
  done?: boolean
}
export default function Imports({
  lang,
  site,
}: {
  lang: Locale
  site: SiteInfo
}) {
  const t = words(lang)
  const [rows, list] = useState<Row[]>([])
  const [publish, enable] = useState(false)
  const [busy, set] = useState(false)
  const [error, fail] = useState('')
  const urls = useRef(new Map<File, string>())
  function message(e: unknown) {
    if (e instanceof Error && e.message === 'conflict')
      return t('内容或地址冲突', 'Duplicate content or path')
    if (e instanceof Error && e.message === 'missing_image')
      return t('缺少关联图片', 'Missing image')
    if (e instanceof Error && e.message === 'draft_folder')
      return t('已跳过草稿目录', 'Draft folder excluded')
    return explain(lang, e)
  }
  async function preview(files: File[]) {
    set(true)
    fail('')
    list([])
    enable(false)
    urls.current.clear()
    try {
      const { names, assets } = await unpack(files)
      const groups = new Map<string, string>()
      const keys = new Set<string>()
      const result: Row[] = []
      const candidates = []
      for (const path of names) {
        try {
          const item = prepare(
            path,
            await assets.get(path)!.text(),
            site.locale,
            groups,
            assets
          )
          const { id, content_id, kind, locale, title, slug } = item.entry
          const key = locale + '/' + kind + '/' + slug
          const language = content_id + locale
          if (keys.has(key) || keys.has(language)) throw new Error('conflict')
          keys.add(key)
          keys.add(language)
          candidates.push({
            id,
            content_id,
            kind,
            locale,
            title,
            slug,
            date: item.date,
            original_path: item.original_path,
          })
          result.push({ path, item })
        } catch (e) {
          result.push({
            path,
            blocked: true,
            error:
              e instanceof Error &&
              [
                'conflict',
                'missing_image',
                'incomplete',
                'draft_folder',
              ].includes(e.message)
                ? message(e)
                : explain(lang, new Error('invalid')),
          })
        }
      }
      const conflicts = new Set(
        candidates.length
          ? await api<string[]>('imports', 'POST', candidates)
          : []
      )
      list(
        result.map(r =>
          r.item && conflicts.has(r.item.entry.id)
            ? { ...r, error: message(new Error('conflict')), blocked: true }
            : r
        )
      )
    } catch (e) {
      fail(message(e))
    } finally {
      set(false)
    }
  }
  async function run() {
    set(true)
    for (const row of rows) {
      if (row.blocked || row.done || !row.item) continue
      const { entry, date, links } = row.item
      try {
        if (!row.saved) {
          let markdown = entry.markdown
          for (const { from, to, file, suffix } of links.slice().reverse()) {
            if (!urls.current.has(file)) {
              const { url } = await api<{ url: string }>(
                'media?name=' + encodeURIComponent(file.name),
                'POST',
                file
              )
              urls.current.set(file, url)
            }
            markdown =
              markdown.slice(0, from) +
              urls.current.get(file) +
              suffix +
              markdown.slice(to)
          }
          await api('imports', 'PUT', {
            ...entry,
            markdown,
            date,
            original_path: row.item.original_path,
          })
          row.saved = true
        }
        if (publish && row.item.canPublish)
          await api('posts/' + entry.id + '/publish', 'POST', {
            version: 1,
            visibility: 'public',
            published_at: date ?? undefined,
          })
        row.done = true
        row.error = undefined
      } catch (e) {
        row.error = message(e)
      }
      list([...rows])
    }
    set(false)
  }
  const ready = rows.filter(r => !r.done && !r.blocked)
  const eligible = ready.filter(r => r.item?.canPublish).length
  const pending = ready.flatMap(row => (row.item ? [row.item] : []))
  const images = new Set(
    pending.flatMap(item => item.links.map(link => link.file))
  ).size
  const pairs =
    pending.length - new Set(pending.map(item => item.entry.content_id)).size
  const skipped = rows.filter(row => row.blocked).length
  const review = pending.filter(item => item.hasHtml).length
  const redirects = pending.filter(
    item =>
      item.original_path &&
      item.original_path !== pathFor(item.entry, site.locale)
  ).length
  const summary = [
    t(`待导入 ${ready.length} 篇`, `Ready ${ready.length}`),
    images && t(`图片 ${images} 张`, `Images ${images}`),
    pairs && t(`双语配对 ${pairs} 组`, `Translation pairs ${pairs}`),
    redirects &&
      t(
        `发布后跳转 ${redirects} 条`,
        `Redirects after publication ${redirects}`
      ),
    review && t(`需检查排版 ${review} 篇`, `Review formatting ${review}`),
    skipped && t(`跳过 ${skipped} 篇`, `Skipped ${skipped}`),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <fieldset
      className='imports flex flex-col gap-[17px] mt-6.5 min-w-0 wrap-anywhere'
      disabled={busy}
    >
      <FilePicker
        lang={lang}
        onFiles={preview}
        busy={
          !busy
            ? ''
            : rows.length
              ? t('导入中…', 'Importing…')
              : t('正在检查文件…', 'Checking files…')
        }
      />
      {!!rows.length && (
        <small role='status'>
          {rows.some(r => r.saved || (!r.blocked && r.error))
            ? [
                t('已完成', 'Completed') +
                  ' ' +
                  rows.filter(r => r.done).length,
                t('失败', 'Failed') +
                  ' ' +
                  rows.filter(r => !r.blocked && r.error).length,
                t('跳过', 'Skipped') + ' ' + skipped,
              ].join(' · ')
            : summary}
        </small>
      )}
      {error && <p role='alert'>{error}</p>}
      {!!ready.length && (
        <>
          {eligible > 0 && (
            <label className='checkbox-field flex items-center gap-2'>
              <input
                type='checkbox'
                checked={publish}
                disabled={rows.some(r => r.saved)}
                onChange={e => enable(e.target.checked)}
              />
              {t(
                '导入后公开发布（含定时）',
                'Publish publicly after import (including schedules)'
              )}
            </label>
          )}
          <button className='button button--primary' onClick={run}>
            {ready.some(r => r.error)
              ? t('重试失败项', 'Retry failed') + ' · ' + ready.length
              : publish && eligible
                ? t(
                    `导入 ${ready.length} 篇，发布 ${eligible} 篇`,
                    `Import ${ready.length}, publish ${eligible}`
                  )
                : t('导入草稿', 'Import drafts') + ' · ' + ready.length}
          </button>
        </>
      )}
      {!!rows.length && (
        <PageList
          lang={lang}
          rows={rows}
          reserved={456}
          rowHeight={74}
          render={({ path, item, error, saved, done, blocked }) => (
            <details
              className='imports__item border-b border-line py-4'
              key={path}
            >
              <summary>
                {path} · {item?.entry.title} {item?.entry.locale}{' '}
                {done
                  ? publish && item?.canPublish
                    ? t('已提交发布', 'Publication saved')
                    : t('草稿已保存', 'Draft saved')
                  : saved
                    ? t('草稿已保存', 'Draft saved')
                    : ''}{' '}
                {item && !blocked && !item.canPublish && !done && (
                  <span className='block text-warning'>
                    {item.hasHtml
                      ? t(
                          '含 HTML 或组件，排版需检查，将保存为草稿',
                          'HTML or components need review. Will save as a draft.'
                        )
                      : t('保留为草稿', 'Will stay a draft')}
                  </span>
                )}
                {error && <span role='alert'>{error}</span>}
              </summary>
              {item && (
                <>
                  <p>
                    {item.original_path &&
                      item.original_path !==
                        pathFor(item.entry, site.locale) && (
                        <>{item.original_path} → </>
                      )}
                    {pathFor(item.entry, site.locale)}
                  </p>
                  <small>
                    {item.entry.tags}{' '}
                    {item.date !== null &&
                      new Date(item.date).toLocaleString(lang, {
                        timeZone: site.timezone,
                      })}{' '}
                    · {item.links.length} {t('张图片', 'images')}
                  </small>
                  <p>{item.entry.markdown.slice(0, 1200)}</p>
                </>
              )}
            </details>
          )}
        />
      )}
    </fieldset>
  )
}
