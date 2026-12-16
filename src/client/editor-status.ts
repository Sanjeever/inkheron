import type { Draft, Entry, Locale } from '../shared/content'
import { visibilityLabels, words } from '../shared/ui'

type EditorState = {
  data: Draft
  meta: Partial<Entry>
  changed: boolean
  saving: boolean
  onDevice: boolean
}

export function editorStatus(
  { data, meta, changed, saving, onDevice }: EditorState,
  lang: Locale,
  now = Date.now()
) {
  const t = words(lang)
  const published =
    !changed && !!meta.path && meta.published_version === data.version
  const scheduled = meta.published_at != null && meta.published_at > now
  // 草稿可能已更改访问权限或发布时间，查看链接始终指向当前发布版本。
  const livePath =
    meta.path && !scheduled && meta.visibility !== 'private' ? meta.path : null

  function status() {
    if (saving) return t('同步中', 'Syncing')
    if (changed)
      return onDevice
        ? t('已保存在此设备', 'Saved on this device')
        : t('保存中…', 'Saving…')
    if (!data.version) return t('草稿', 'Draft')
    if (!meta.path) return t('草稿已保存', 'Draft saved')
    if (!published)
      return t('修改已保存，尚未发布', 'Changes saved, not published')
    if (scheduled) return t('定时', 'Scheduled')
    if (meta.visibility === 'private') return t('仅自己可见', 'Only me')
    return t('已发布', 'Published')
  }

  function publishLabel() {
    const visibility = data.draft_visibility
    const audience = visibilityLabels(lang)[visibility]
    if (data.draft_publish_at !== null && data.draft_publish_at > now)
      return t('定时发布', 'Schedule') + ' · ' + audience
    if (visibility === 'private') return t('保存为仅自己可见', 'Save privately')
    const action = meta.path
      ? t('发布修改', 'Publish changes')
      : t('发布', 'Publish')
    return action + ' · ' + audience
  }

  return {
    status: status(),
    livePath,
    publishLabel: published ? null : publishLabel(),
  }
}
