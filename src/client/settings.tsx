import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { words } from '../shared/ui'
import type {
  SiteInfo,
  Locale,
  MenuPage,
  MenuItem,
  EntrySummary,
} from '../shared/content'
import { Account } from './account'
import { BackupPanel } from './backup-panel'
import { NavigationFields } from './navigation'
import { orderedMenu } from '../shared/paths'
import { SiteIconField, uploadIcons, type IconChanges } from './site-icons'
import { useTranslation } from 'react-i18next'
import { adminI18n } from './i18n'
import { api } from './api'
import { useAdminAction } from './admin-action'

const build = import.meta.env.INKHERON_BUILD as {
  commit: string
  time: string
} | null

type Props = {
  lang: Locale
  section: string
  site: SiteInfo
  hasLocalDrafts: boolean
  bilingual: boolean
  setBilingual: (value: boolean) => void
  updateSite: (site: SiteInfo) => void
  refresh: () => Promise<void>
}
export function Settings({
  lang,
  section,
  site,
  hasLocalDrafts,
  bilingual,
  setBilingual,
  updateSite,
  refresh,
}: Props) {
  const [menuPages, setMenuPages] = useState<MenuPage[]>()
  const [menuItems, setMenuItems] = useState<MenuItem[]>()
  const [icons, setIcons] = useState<IconChanges>({})
  const [empty, isEmpty] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(
    'idle'
  )
  const { error, setError, run } = useAdminAction(lang)
  const t = words(lang)
  const { t: label } = useTranslation(undefined, { i18n: adminI18n, lng: lang })
  useEffect(() => {
    let current = true
    isEmpty(false)
    if (section === 'navigation')
      run(async () => {
        const rows = await api<MenuPage[]>('settings/pages')
        if (current) setMenuPages(rows)
      })
    if (section === 'data')
      run(async () => {
        const rows = await api<EntrySummary[]>('posts')
        if (current) isEmpty(!rows.length)
      })
    return () => {
      current = false
    }
  }, [section, site])
  const imageField = (field: keyof IconChanges) => (
    <SiteIconField
      key={field}
      lang={lang}
      field={field}
      saved={site[field]}
      value={icons[field]}
      change={value => {
        setError('')
        setSaveState('idle')
        setIcons(current => ({
          ...current,
          [field]: value,
        }))
      }}
    />
  )
  return (
    <>
      {error && <p role='alert'>{error}</p>}
      <div
        className='settings__tabs mt-4.5 mb-6 flex flex-wrap gap-x-4.5 gap-y-1 border-b border-line'
        role='navigation'
        aria-label={label('settings')}
      >
        {(
          [
            ['site', t('站点', 'Site')],
            ['navigation', t('导航', 'Navigation')],
            ['account', t('账户', 'Account')],
            ['data', t('数据', 'Data')],
            ['advanced', t('高级', 'Advanced')],
          ] as const
        ).map(([key, title]) => (
          <Link
            key={key}
            className='-mb-px inline-flex min-h-10 items-center border-b-2 border-transparent font-medium text-muted hover:text-fg aria-[current]:border-current aria-[current]:text-fg'
            to='/admin'
            search={{ tab: 'settings', section: key }}
            aria-current={section === key ? 'page' : undefined}
          >
            {title}
          </Link>
        ))}
      </div>
      <div className='settings__body max-w-[560px]'>
        {section === 'site' ||
        section === 'navigation' ||
        section === 'advanced' ? (
          <form
            key={JSON.stringify(site)}
            onChange={() => setSaveState('idle')}
            onSubmit={event => {
              event.preventDefault()
              const { translations, show_attribution, ...input } =
                Object.fromEntries(new FormData(event.currentTarget))
              run(async () => {
                setSaveState('saving')
                try {
                  const images =
                    section === 'site' ? await uploadIcons(icons, setIcons) : {}
                  const saved = await api<SiteInfo>('settings', 'PUT', {
                    ...site,
                    ...input,
                    ...images,
                    show_attribution:
                      section === 'site'
                        ? Number(!!show_attribution)
                        : site.show_attribution,
                    ...(section === 'navigation' && menuItems
                      ? { navigation: menuItems }
                      : {}),
                  })
                  setIcons({})
                  updateSite({ ...site, ...saved })
                  if (section === 'advanced') {
                    localStorage.setItem(
                      'inkheron.bilingual',
                      String(!!translations)
                    )
                    setBilingual(!!translations)
                  }
                  setSaveState('saved')
                } catch (e) {
                  setSaveState('idle')
                  throw e
                }
              })
            }}
          >
            <fieldset
              className='flex min-w-0 flex-col gap-3.5'
              disabled={saveState === 'saving'}
            >
              {section === 'site' ? (
                <>
                  <div className='grid grid-cols-2 gap-3.5 max-[481px]:grid-cols-1'>
                    <label>
                      {t('站点名称', 'Site name')}
                      <input
                        name='name'
                        defaultValue={site.name}
                        required
                        maxLength={80}
                      />
                    </label>
                    <label>
                      {t('作者', 'Author')}
                      <input
                        name='author'
                        defaultValue={site.author}
                        required
                        maxLength={80}
                      />
                    </label>
                  </div>
                  {imageField('logo_id')}
                  <label className='checkbox-field flex items-center gap-2'>
                    <input
                      type='checkbox'
                      name='show_attribution'
                      defaultChecked={!!site.show_attribution}
                    />
                    {t(
                      '在页脚显示「使用 InkHeron 构建」',
                      'Show “Built with InkHeron” in the footer'
                    )}
                  </label>
                  <details>
                    <summary>{t('首页与页脚', 'Homepage and footer')}</summary>
                    <div className='flex flex-col gap-3.5'>
                      {imageField('avatar_id')}
                      <label>
                        {t('首页简介', 'Homepage bio')}
                        <textarea
                          rows={2}
                          name='bio'
                          maxLength={280}
                          defaultValue={site.bio}
                        />
                      </label>
                      <label>
                        {t('页脚文字', 'Footer text')}
                        <input
                          name='footer'
                          maxLength={160}
                          defaultValue={site.footer}
                          placeholder={'© ' + site.author}
                        />
                      </label>
                    </div>
                  </details>
                </>
              ) : section === 'navigation' ? (
                menuPages && (
                  <NavigationFields
                    lang={lang}
                    pages={menuPages}
                    items={menuItems ?? orderedMenu(site.navigation, menuPages)}
                    change={value => {
                      setSaveState('idle')
                      setMenuItems(value)
                    }}
                  />
                )
              ) : (
                <>
                  <label className='checkbox-field flex items-center gap-2'>
                    <input
                      type='checkbox'
                      name='translations'
                      defaultChecked={bilingual}
                    />
                    {t(
                      '在此设备显示双语写作工具',
                      'Show translation tools on this device'
                    )}
                  </label>
                </>
              )}
              <div className='flex items-center gap-2.5'>
                <button
                  className='button button--primary'
                  disabled={
                    saveState === 'saved' ||
                    (section === 'navigation' && !menuItems)
                  }
                  aria-live='polite'
                >
                  {saveState === 'saving'
                    ? t('保存中…', 'Saving…')
                    : saveState === 'saved'
                      ? t('已保存', 'Saved')
                      : t('保存', 'Save')}
                </button>
              </div>
            </fieldset>
            {section === 'advanced' && build && (
              <small>
                InkHeron{' '}
                <code title={build.commit}>{build.commit.slice(0, 8)}</code>
                {' · '}
                <time dateTime={build.time}>
                  {new Date(build.time).toLocaleString(lang)}
                </time>
              </small>
            )}
          </form>
        ) : section === 'account' ? (
          <Account lang={lang} signedOut={() => run(refresh)} />
        ) : (
          <div className='flex flex-col gap-[17px]'>
            <Link
              className='flex min-h-8 items-center gap-2.5 self-start text-accent'
              to='/admin'
              search={{ tab: 'imports' }}
            >
              {t('批量导入', 'Import')}
              <ArrowUpRight size={14} />
            </Link>
            <BackupPanel
              lang={lang}
              empty={empty && !hasLocalDrafts}
              refresh={refresh}
            />
          </div>
        )}
      </div>
    </>
  )
}
