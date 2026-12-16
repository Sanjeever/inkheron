import { useEffect, useRef, useState } from 'react'
import type { Locale } from '../shared/content'
import { imageLimit, imageTypes } from '../shared/images'
import { siteIcon } from '../shared/paths'
import { words } from '../shared/ui'
import { api } from './api'

const iconFields = ['logo_id', 'avatar_id'] as const
type IconField = (typeof iconFields)[number]
type IconValue = File | string | null
export type IconChanges = Partial<Record<IconField, IconValue>>

export async function uploadIcons(
  changes: IconChanges,
  uploaded: (changes: IconChanges) => void
) {
  const result = { ...changes }
  for (const field of iconFields) {
    const file = result[field]
    if (!(file instanceof File)) continue
    const { id } = await api<{ id: string }>(
      'media?name=' + encodeURIComponent(file.name),
      'POST',
      file
    )
    result[field] = id
    uploaded({ ...result })
  }
  return result
}

export function SiteIconField({
  field,
  saved,
  value = saved,
  lang,
  change,
}: {
  field: IconField
  saved: string | null
  value?: IconValue
  lang: Locale
  change: (value: IconValue) => void
}) {
  const t = words(lang)
  const label = {
    logo_id: t('站点 Logo 与浏览器图标', 'Site logo and favicon'),
    avatar_id: t('作者头像', 'Author avatar'),
  }[field]
  const action = value === null ? t('上传', 'Upload') : t('更换', 'Replace')
  const reset = t('恢复默认', 'Restore default')
  const picker = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string>()
  const [error, fail] = useState<'large' | 'invalid' | ''>('')
  useEffect(() => {
    if (!(value instanceof File)) {
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(value)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value])
  return (
    <div className='siteIcon' role='group' aria-label={label}>
      <span className='iconPreview'>
        <img
          src={value instanceof File ? preview : siteIcon(value)}
          width={32}
          height={32}
          alt={label}
          onError={() => {
            if (value instanceof File) change(saved)
            fail('invalid')
          }}
        />
      </span>
      <span>{label}</span>
      <div className='row'>
        <button
          type='button'
          className='button button--secondary'
          aria-label={action + ' ' + label}
          onClick={() => picker.current?.click()}
        >
          {action}
        </button>
        <input
          type='file'
          hidden
          ref={picker}
          aria-label={label}
          accept={imageTypes.join(',')}
          onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            if (file.size > imageLimit) return fail('large')
            if (!imageTypes.some(type => type === file.type))
              return fail('invalid')
            fail('')
            change(file)
          }}
        />
        {value !== null && (
          <button
            type='button'
            aria-label={reset + ' ' + label}
            onClick={() => {
              fail('')
              change(null)
            }}
          >
            {reset}
          </button>
        )}
      </div>
      {error && (
        <small role='alert'>
          {error === 'large'
            ? t('图片不能超过 10 MiB。', 'Choose an image up to 10 MiB.')
            : t(
                '请选择有效的 PNG、JPEG、WebP、GIF 或 AVIF 图片。',
                'Choose a valid PNG, JPEG, WebP, GIF or AVIF image.'
              )}
        </small>
      )}
    </div>
  )
}
