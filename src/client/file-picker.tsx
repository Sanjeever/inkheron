import { useRef, useState } from 'react'
import { FileInput, ImagePlus, LoaderCircle } from 'lucide-react'
import type { Locale } from '../shared/content'
import { imageTypes } from '../shared/images'
import { words } from '../shared/ui'

export function FilePicker({
  lang,
  images = false,
  busy,
  onFiles,
}: {
  lang: Locale
  images?: boolean
  busy: string
  onFiles: (files: File[]) => void
}) {
  const t = words(lang)
  const input = useRef<HTMLInputElement>(null)
  const [dragging, drag] = useState(false)
  const Icon = busy ? LoaderCircle : images ? ImagePlus : FileInput
  const action = images
    ? t('上传图片', 'Upload images')
    : t('选择文件', 'Choose files')
  function take(files: FileList | null) {
    if (!busy && files?.length) onFiles(Array.from(files))
  }
  return (
    <div
      className='file-picker flex flex-wrap items-center gap-x-4.5 gap-y-3 rounded-[9px] border border-dashed bg-surface p-5.5 data-[dragging=true]:bg-selected'
      data-dragging={dragging}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
        drag(!busy)
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          drag(false)
      }}
      onDrop={event => {
        event.preventDefault()
        drag(false)
        take(event.dataTransfer.files)
      }}
    >
      <button
        type='button'
        disabled={!!busy}
        className='button button--primary min-h-10'
        onClick={() => input.current?.click()}
      >
        <Icon
          className={busy ? 'motion-safe:animate-spin' : undefined}
          size={16}
          aria-hidden='true'
        />
        {busy || action}
      </button>
      <input
        ref={input}
        hidden
        disabled={!!busy}
        aria-label={action}
        type='file'
        multiple
        accept={images ? imageTypes.join(',') : '.md,.markdown,.zip,image/*'}
        onChange={event => {
          take(event.target.files)
          event.target.value = ''
        }}
      />
      <small>
        {images
          ? t(
              '或拖放图片到此处，每张不超过 10 MiB',
              'Or drop images here, up to 10 MiB each'
            )
          : t(
              '或拖放 Markdown、关联图片或 ZIP 到此处',
              'Or drop Markdown, related images or ZIP files here'
            )}
      </small>
    </div>
  )
}
