import { useEffect, useState, type Ref, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronDown, Settings2 } from 'lucide-react'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import type { useDraftSync } from './draft-sync'
import { editorStatus } from './editor-status'

type Props = {
  lang: Locale
  sync: ReturnType<typeof useDraftSync>
  busy: boolean
  close: () => void
  header: Ref<HTMLElement>
  panelButton: Ref<HTMLButtonElement>
  panel: boolean
  settingsLabel: string
  onSettings: (open: boolean, focusVisibility?: boolean) => void
  publish: () => void
  setError: (message: string) => void
  children: ReactNode
}
export function EditorHeader({
  lang,
  sync,
  busy,
  close,
  header,
  panelButton,
  panel,
  settingsLabel,
  onSettings,
  publish,
  setError,
  children,
}: Props) {
  const { saving, recovery } = sync
  const t = words(lang)
  const { status, livePath, publishLabel } = editorStatus(sync, lang)
  const [copied, setCopied] = useState(false)
  const copyLabel = t('复制链接', 'Copy link')
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <header className='row between' ref={header}>
      <div className='row editStatus'>
        <button
          aria-label={t('返回', 'Back')}
          className='button button--icon'
          title={t('返回', 'Back')}
          disabled={busy || saving}
          onClick={close}
        >
          <ArrowLeft size={18} />
        </button>
        <small role='status'>{status}</small>
        {livePath && (
          <a href={livePath} target='_blank' rel='noreferrer'>
            {t('查看', 'View')} <ArrowUpRight size={13} aria-hidden />
          </a>
        )}
      </div>
      <div className='row'>
        {children}
        <button
          className='button button--icon'
          aria-label={settingsLabel}
          ref={panelButton}
          title={settingsLabel}
          aria-expanded={panel}
          onClick={() => onSettings(!panel)}
        >
          <Settings2 size={17} />
        </button>
        {publishLabel === null ? (
          livePath && (
            <button
              className='button button--secondary copy-button'
              data-label={copyLabel}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    new URL(livePath, location.origin).href
                  )
                  setCopied(true)
                } catch {
                  setError(
                    t(
                      '无法复制，请打开文章后复制地址。',
                      'Open the article and copy the address from your browser.'
                    )
                  )
                }
              }}
            >
              <span>{copied ? t('已复制', 'Copied') : copyLabel}</span>
            </button>
          )
        ) : (
          <div className='publishActions'>
            <button
              className='button button--primary'
              disabled={busy || !!recovery}
              onClick={() => {
                setCopied(false)
                publish()
              }}
            >
              {publishLabel}
            </button>
            <button
              className='button button--primary button--icon'
              aria-label={t('更改访问权限', 'Change visibility')}
              title={t('更改访问权限', 'Change visibility')}
              onClick={() => onSettings(true, true)}
            >
              <ChevronDown size={15} />
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
