import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react'
import type { Locale } from './content'

export const words = (lang: Locale) => (zh: string, en: string) =>
  lang === 'zh-CN' ? zh : en
export function visibilityLabels(lang: Locale): Record<string, string> {
  const t = words(lang)
  return {
    public: t('公开', 'Public'),
    unlisted: t('持链接可见', 'Anyone with the link'),
    private: t('仅自己可见', 'Only me'),
  }
}
export function useNavigationMenu(breakpoint: string) {
  const [menu, setMenu] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const navigation = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    const screen = matchMedia(breakpoint)
    const close = () => setMenu(false)
    const dismiss = (event: Event) => {
      if (
        event.target instanceof Node &&
        !menuButton.current?.contains(event.target) &&
        !navigation.current?.contains(event.target)
      )
        close()
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    screen.addEventListener('change', close)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      screen.removeEventListener('change', close)
    }
  }, [menu, breakpoint])
  function closeMenu() {
    if (menu) menuButton.current?.focus()
    setMenu(false)
  }
  return { menu, setMenu, menuButton, navigation, closeMenu }
}
export function Select(props: ComponentProps<'select'>) {
  return (
    <span className='select-field grid min-w-0 items-center *:col-start-1 *:row-start-1'>
      <select className='peer appearance-none pr-8.5' {...props} />
      <ChevronDown
        className='pointer-events-none mr-2.5 justify-self-end text-muted peer-disabled:opacity-55'
        size={15}
        aria-hidden
      />
    </span>
  )
}
export function Theme({ lang }: { lang: Locale }) {
  const [theme, set] = useState<string>()
  const value = theme ?? 'system'
  const t = words(lang)
  const modes: Record<string, string> = {
    system: t('跟随系统', 'System'),
    light: t('浅色', 'Light'),
    dark: t('深色', 'Dark'),
  }
  useEffect(() => {
    set(document.documentElement.dataset.theme ?? 'system')
  }, [])
  const label = t('主题', 'Theme')
  const Icon = value === 'system' ? Monitor : value === 'light' ? Sun : Moon
  return (
    <span
      className='button button--icon theme-picker relative'
      title={label + ' · ' + modes[value]}
    >
      <Icon size={17} aria-hidden />
      <select
        className='absolute inset-0 h-full p-0 text-[16px] opacity-0'
        aria-label={label}
        disabled={theme === undefined}
        value={value}
        onChange={event => {
          const next = event.target.value
          localStorage.setItem('theme', next)
          document.documentElement.dataset.theme = next
          set(next)
        }}
      >
        {Object.entries(modes).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </span>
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
