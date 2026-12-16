import { useEffect, useRef } from 'react'
import type { EditorView } from 'prosemirror-view'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { imageDisplay } from '../shared/images'

export function ImageDetails({
  view,
  position,
  lang,
  close,
}: {
  view: EditorView
  position: number
  lang: Locale
  close: () => void
}) {
  const t = words(lang)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current!.showModal()
  }, [])
  const node = view.state.doc.nodeAt(position)!
  const { src, width } = imageDisplay(node.attrs.src)
  function dismiss() {
    dialog.current!.close()
    close()
    view.focus()
  }
  return (
    <dialog
      ref={dialog}
      className='m-auto max-h-[90dvh] w-[min(94vw,500px)] p-5'
      aria-labelledby='image-title'
      onCancel={dismiss}
      onKeyDown={e => e.stopPropagation()}
    >
      <form
        className='flex flex-col gap-[17px]'
        onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const size = Number(data.get('width'))
          view.dispatch(
            view.state.tr.setNodeMarkup(position, undefined, {
              src: size ? src + '#width=' + size : src,
              alt: data.get('alt'),
              title: data.get('caption') || null,
            })
          )
          dismiss()
        }}
      >
        <h2 id='image-title'>{t('编辑图片', 'Edit image')}</h2>
        <label>
          {t('替代文字', 'Alt text')}
          <input name='alt' defaultValue={node.attrs.alt} />
        </label>
        <label>
          {t('图片说明', 'Caption')}
          <input name='caption' defaultValue={node.attrs.title ?? ''} />
        </label>
        <label>
          {t('宽度（像素）', 'Width (px)')}
          <input
            name='width'
            type='number'
            min='1'
            max='9999'
            defaultValue={width}
            placeholder={t('自动', 'Auto')}
          />
        </label>
        <div className='flex items-center justify-end gap-2.5'>
          <button
            type='button'
            className='button button--secondary'
            onClick={dismiss}
          >
            {t('取消', 'Cancel')}
          </button>
          <button className='button button--primary'>
            {t('应用', 'Apply')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
