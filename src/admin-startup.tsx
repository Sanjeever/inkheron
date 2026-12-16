import type { Locale } from './shared/content'
import { words } from './shared/ui'

export function AdminStartup({ lang }: { lang: Locale }) {
  return (
    <main className='grid min-h-svh place-items-center px-6 py-17'>
      <div className='startup logo flex-col gap-5 text-[22px]' role='status'>
        <span className='relative' aria-hidden='true'>
          <img src='/heron.svg' width='44' height='44' alt='' />
        </span>
        InkHeron
        <span className='sr-only'>{words(lang)('加载中…', 'Loading…')}</span>
      </div>
    </main>
  )
}
