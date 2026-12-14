import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
export async function api<T = void>(
  path: string,
  method = 'GET',
  body?: unknown
): Promise<T> {
  const file = body instanceof File
  const res = await fetch('/api/v1/' + path, {
    method,
    headers: body && !file ? { 'Content-Type': 'application/json' } : {},
    body: file ? body : JSON.stringify(body),
  })
  if (!res.headers.get('Content-Type')?.includes('application/json'))
    throw new Error('server')
  const data = await res.json()
  if (!res.ok)
    throw new Error(
      typeof data === 'object' && data && 'error' in data
        ? String(data.error)
        : 'server'
    )
  return data as T
}
export function explain(lang: Locale, error: unknown) {
  const t = words(lang)
  const messages: Record<string, string> = {
    unsynced: t('请先同步本机草稿。', 'Sync local drafts first.'),
    missing: t(
      '找不到内容，可能已移到回收站。',
      'Content not found. Check the trash.'
    ),
    capacity: t(
      '令牌已达 50 个，请先撤销旧令牌。',
      'Revoke an old token before creating more than 50.'
    ),
    duplicate: t(
      '内容重复或评论已关闭。',
      'Duplicate comment or discussion closed.'
    ),
    challenge: t('人机验证失败，请重试。', 'Verification failed. Try again.'),
    archive: t(
      '无法读取备份，请检查文件和备份密码。',
      'Cannot read the backup. Check the file and password.'
    ),
    nonempty: t('只能恢复到空站点。', 'Restore requires an empty site.'),
    changed: t(
      '导出期间内容发生变化，请重新导出。',
      'Content changed during export. Start a new export.'
    ),
    key: t('初始化密钥不正确。', 'Incorrect setup key.'),
    config: t(
      '缺少认证密钥，请检查 Worker 配置。',
      'Check the Worker authentication secrets.'
    ),
    credentials: t(
      '请检查用户名和密码，或重新登录。',
      'Check your credentials or sign in again.'
    ),
    conflict: t(
      '版本冲突。本地修改已保留，请对照云端版本。',
      'Version conflict. Local changes kept. Compare with the saved draft.'
    ),
    limit: t('请求太频繁，请稍后再试。', 'Too many attempts. Try again later.'),
    invalid: t(
      '请检查输入内容和文件格式。',
      'Check your fields and file format.'
    ),
    path: t('此地址已被占用。', 'This URL is already in use.'),
    reader_required: t(
      '请输入至少 8 个字符的阅读密码。',
      'Use a reading password of at least 8 characters.'
    ),
    reader: t(
      '阅读密码错误或文章已更改。',
      'Incorrect reading password or the post has changed.'
    ),
    scheduled: t(
      '已发布的文章暂不支持定时替换。',
      'Scheduling a replacement for a live post is not available yet.'
    ),
    incomplete: t(
      '请检查标题、永久链接和正文。',
      'Check the title, slug and body.'
    ),
    large: t('内容或图片过大。', 'Content or image too large.'),
    localRead: t('无法读取本地草稿。', 'Cannot read the local draft.'),
    referenced: t(
      '图片已被引用或已删除，请重新扫描。',
      'The image is in use or has been deleted. Scan again.'
    ),
    local: t(
      '本地保存失败，请导出草稿。',
      'Local storage failed. Export the draft.'
    ),
    offline: t(
      '暂时无法同步，修改已保留在本机。',
      'Cannot sync. Changes kept on this device.'
    ),
  }
  return (
    (error instanceof Error && messages[error.message]) ||
    t(
      '操作失败，请检查连接和服务日志。',
      'Request failed. Check connectivity and server logs.'
    )
  )
}
