import { env } from 'cloudflare:workers'
import { json } from '../auth'
import { purgeStatements } from '../content'
import { unused } from '../media'

// 草稿每次保存都会递增版本。另记直接生效的发布、合集及扩展设置。
const entries = `select t.id,'entry',json_array(d.version,t.current_revision,t.path,t.published_at,t.trashed_at,
  t.visibility,t.reader_salt,t.comments_open,g.name,g.position) as original
  from content_translations t join content_drafts d on t.id=d.id left join series g on g.translation_id=t.id`
const extensions = `select id,'extension',json_array(kind,locale,title,description,links,image_id,position,visible) as original from showcases`

export function markSamples() {
  const db = env.DB
  return [
    entries,
    extensions,
    "select id,'image',null from media",
    "select id,'comment',null from comments",
  ].map(sql => db.prepare('insert into sample_items(id,kind,original) ' + sql))
}

export async function clearSample() {
  const db = env.DB
  const target = "select id from sample_items where kind='entry'"
  const results = await db.batch<{ id: string }>([
    db.prepare(`delete from sample_items where kind='entry' and (
      not exists(select 1 from (${entries}) e where e.id=sample_items.id and e.original=sample_items.original)
      or exists(select 1 from comments c where c.translation_id=sample_items.id and c.id not in (select id from sample_items where kind='comment')))`),
    db.prepare(`delete from showcases where id in (select s.id from sample_items s join (${extensions}) x
      on x.id=s.id and x.original=s.original where s.kind='extension')`),
    db.prepare(
      `update content_translations set trashed_at=1 where id in (${target})`
    ),
    ...purgeStatements(target),
    db.prepare(`update site set extensions=extensions & (
      coalesce((select sum(distinct case kind when 'projects' then 1 when 'albums' then 2 else 4 end) from showcases),0))
      where exists(select 1 from sample_items)`),
    db.prepare(
      `delete from media where id in (select id from sample_items where kind='image') and ${unused} returning id`
    ),
    db.prepare('delete from sample_items'),
  ])
  const ids = results.at(-2)!.results.map(r => r.id)
  if (ids.length) {
    await env.MEDIA.delete(ids)
    await db
      .prepare(
        'delete from pending_media_deletes where id in (select value from json_each(?))'
      )
      .bind(JSON.stringify(ids))
      .run()
  }
  return json({})
}
