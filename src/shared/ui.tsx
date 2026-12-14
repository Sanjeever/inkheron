import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import type { Locale } from './content'

export const words = (lang: Locale) => (zh: string, en: string) =>
  lang === 'zh-CN' ? zh : en
export function Theme({ lang }: { lang: Locale }) {
  const [value, set] = useState('system')
  const t = words(lang)
  const modes = ['system', 'light', 'dark']
  useEffect(() => {
    set(document.documentElement.dataset.theme ?? 'system')
  }, [])
  const label =
    t('主题', 'Theme') +
    ' · ' +
    [t('跟随系统', 'System'), t('浅色', 'Light'), t('深色', 'Dark')][
      modes.indexOf(value)
    ]
  const Icon = value === 'system' ? Monitor : value === 'light' ? Sun : Moon
  return (
    <button
      type='button'
      className='icon'
      title={label}
      aria-label={label}
      onClick={() => {
        const next = modes[(modes.indexOf(value) + 1) % 3]
        localStorage.setItem('theme', next)
        document.documentElement.dataset.theme = next
        set(next)
      }}
    >
      <Icon size={17} />
    </button>
  )
}
export function Logo() {
  return (
    <a className='logo' href='/'>
      <img src='/heron.svg' width='29' height='29' alt='' />
      InkHeron
    </a>
  )
}
