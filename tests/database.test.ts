import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { it, expect, onTestFinished } from 'vitest'

function freshDatabase() {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  const migrations = readdirSync('migrations')
    .filter(s => s.endsWith('.sql'))
    .sort()
  for (const file of migrations)
    db.exec(
      'begin;' + readFileSync('migrations/' + file, 'utf8') + '\n;commit;'
    )
  return db
}

it('indexes published content and protects referenced media on a fresh site', () => {
  const db = freshDatabase()
  db.exec(`
    insert into contents values('one','post',1);
    insert into content_translations(id,content_id,locale) values('en','one','en');
    insert into content_revisions values('r','en',1,'Test','','Alpha, Beta','text',1);
    insert into media values('m','en','one.png','image/png',100,1);
    insert into media_references values('r','m');
    update content_translations set current_revision='r',published_at=1,path='/posts/test';
  `)
  expect(db.prepare('pragma foreign_key_check').all()).toEqual([])
  expect(
    db.prepare('select name from revision_tags order by name').all()
  ).toEqual([{ name: 'Alpha' }, { name: 'Beta' }])
  const search = db.prepare(
    "select revision_id from publication_search where publication_search match 'text'"
  )
  expect(search.all()).toEqual([{ revision_id: 'r' }])
  db.exec("update content_translations set visibility='private'")
  expect(search.all()).toEqual([])
  expect(() => db.exec('delete from media')).toThrow(/foreign key/i)
  expect(db.prepare('select * from pending_media_deletes').all()).toEqual([])
  db.exec('delete from media_references;delete from media;')
  expect(db.prepare('select id from pending_media_deletes').all()).toEqual([
    { id: 'm' },
  ])
})

it('requires a device ID for every session', () => {
  const db = freshDatabase()
  expect(() =>
    db.exec("insert into sessions(digest,expires) values('token',1)")
  ).toThrow(/sessions.device_id/)
})

it('distinguishes missing restore counts from zero on an empty site', () => {
  const db = freshDatabase()
  const marker = db.prepare(
    "insert into restore_stage values('batch',?,'site',?)"
  )
  const counts = { drafts: 0, revisions: 0, media: 0 }
  expect(() => marker.run('commit', '{}')).toThrow('incomplete archive')
  marker.run('commit', JSON.stringify(counts))
  expect(() => marker.run('verify', JSON.stringify(counts))).toThrow(
    'incomplete archive'
  )
  const features = { comments: 0, daily_views: 0, showcases: 0 }
  marker.run('verify', JSON.stringify({ ...counts, features }))
})
