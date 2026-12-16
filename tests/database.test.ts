import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { it, expect, onTestFinished } from 'vitest'

function freshDatabase(
  beforeMigration?: (db: DatabaseSync, file: string) => void
) {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  const migrations = readdirSync('migrations')
    .filter(s => s.endsWith('.sql'))
    .sort()
  for (const file of migrations) {
    beforeMigration?.(db, file)
    db.exec(
      'begin;' + readFileSync('migrations/' + file, 'utf8') + '\n;commit;'
    )
  }
  return db
}

it('upgrades a populated rolling baseline without losing the site or its content', () => {
  const db = freshDatabase((db, file) => {
    if (file !== '0002_show_attribution.sql') return
    db.exec(`
      insert into site(id,name,author,locale,timezone,username,credential,comments_enabled)
        values(1,'Journal','Writer','en','UTC','writer','test',1);
      insert into contents values('one','post',1);
      insert into content_translations(id,content_id,locale) values('en','one','en');
      insert into content_revisions values('r','en',1,'First','','','Flowers',1);
      update content_translations set current_revision='r',published_at=1,path='/posts/first';
    `)
  })
  expect(
    db.prepare('select name,comments_enabled,show_attribution from site').get()
  ).toEqual({
    name: 'Journal',
    comments_enabled: 1,
    show_attribution: 1,
  })
  expect(
    db.prepare('select path,current_revision from content_translations').get()
  ).toEqual({
    path: '/posts/first',
    current_revision: 'r',
  })
  expect(
    db
      .prepare(
        "select revision_id from publication_search where publication_search match 'Flowers'"
      )
      .get()
  ).toEqual({ revision_id: 'r' })
  expect(
    db
      .prepare(
        'select title from content_revisions indexed by archive_title where id=?'
      )
      .get('r')
  ).toEqual({ title: 'First' })
  expect(db.prepare('pragma foreign_key_check').all()).toEqual([])
})

it('keeps the administrator and footer preference when adding the site profile', () => {
  const db = freshDatabase((db, file) => {
    if (file !== '0003_site_profile.sql') return
    db.exec(`insert into site(id,name,author,locale,timezone,username,credential,show_attribution)
      values(1,'Journal','Writer','en','UTC','writer','test',0)`)
  })
  expect(
    db
      .prepare(
        'select username,credential,show_attribution,avatar_id,bio,footer,navigation from site'
      )
      .get()
  ).toEqual({
    username: 'writer',
    credential: 'test',
    show_attribution: 0,
    avatar_id: null,
    bio: '',
    footer: '',
    navigation: '[]',
  })
  expect(() => db.exec("update site set avatar_id='missing'")).toThrow(
    /foreign key/i
  )
  expect(db.prepare('pragma foreign_key_check').all()).toEqual([])
})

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

it('protects shared site images until both settings are cleared', () => {
  const db = freshDatabase()
  db.exec(`
    insert into site(id,name,author,locale,timezone,username,credential)
      values(1,'Site','Writer','en','UTC','writer','test');
    insert into media values('m',null,'logo.png','image/png',100,1);
    update site set logo_id='m',favicon_id='m';
  `)
  expect(() => db.exec('delete from media')).toThrow(/foreign key/i)
  db.exec('update site set logo_id=null')
  expect(() => db.exec('delete from media')).toThrow(/foreign key/i)
  db.exec('update site set favicon_id=null;delete from media')
  expect(() => db.exec("update site set logo_id='m'")).toThrow(/foreign key/i)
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
  const features = { comments: 0 }
  marker.run('verify', JSON.stringify({ ...counts, features }))
})
