import { env } from 'cloudflare:workers'
import { drizzle } from 'drizzle-orm/d1'
import { and, eq, sql } from 'drizzle-orm'
import { siteInfo, type SiteInfo } from '../shared/content'
import { HttpError, json } from './http'
import { site } from './schema'

export const profileColumns =
  'name,author,locale,timezone,logo_id,avatar_id,bio,footer,show_attribution'
export const siteQuery = 'select ' + profileColumns + ',navigation from site'
export type SiteRow = Omit<SiteInfo, 'navigation'> & { navigation: string }

export function decodeSite<T extends SiteRow>(row: T) {
  const { navigation, ...profile } = row
  return {
    ...profile,
    navigation: JSON.parse(navigation) as SiteInfo['navigation'],
  }
}

export function readSite() {
  return env.DB.prepare('select ' + profileColumns + ' from site').first<
    Omit<SiteInfo, 'navigation'>
  >()
}

export async function saveSettings(input: unknown) {
  const data = siteInfo
    .partial({
      show_attribution: true,
      avatar_id: true,
      bio: true,
      footer: true,
      navigation: true,
    })
    .parse(input)
  const hasImage = (id: string | null | undefined) =>
    id ? sql`exists(select 1 from media where id=${id})` : undefined
  const saved = await drizzle(env.DB)
    .update(site)
    .set(data)
    .where(
      and(
        eq(site.locale, data.locale),
        hasImage(data.logo_id),
        hasImage(data.avatar_id)
      )
    )
    .returning({
      name: site.name,
      author: site.author,
      locale: site.locale,
      timezone: site.timezone,
      logo_id: site.logo_id,
      avatar_id: site.avatar_id,
      bio: site.bio,
      footer: site.footer,
      show_attribution: site.show_attribution,
      navigation: site.navigation,
    })
  if (!saved.length) throw new HttpError(409, 'conflict')
  return json(saved[0])
}
