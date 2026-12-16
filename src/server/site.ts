import type { SiteInfo } from '../shared/content'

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
