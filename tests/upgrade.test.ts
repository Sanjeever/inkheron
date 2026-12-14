import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { it, expect } from 'vitest'

it('preserves published references and cleanup triggers through upgrades', () => {
  const db = new DatabaseSync(':memory:')
  const migrations = readdirSync('migrations')
    .filter(s => s.endsWith('.sql'))
    .sort()
  for (const file of migrations) {
    if (file.startsWith('0009')) {
      db.exec(`insert into contents values('one','post',1);
 insert into content_translations(id,content_id,locale) values('en','one','en');
 insert into content_drafts values('en',1,'Test','','','Alpha, Beta','text',1);
 insert into content_revisions values('r','en',1,'Test','','Alpha, Beta','text',1);
 insert into media values('m','en','one.png','image/png',100,1);
 insert into media_references values('r','m');
 update content_translations set current_revision='r',published_at=1,path='/posts/test';`)
    }
    db.exec(
      'begin;' + readFileSync('migrations/' + file, 'utf8') + '\n;commit;'
    )
  }
  expect(db.prepare('pragma foreign_key_check').all()).toEqual([])
  expect(db.prepare('select count(*) as n from revision_tags').get()?.n).toBe(2)
  expect(
    db.prepare('select media_id from media_references').get()?.media_id
  ).toBe('m')
  expect(db.prepare('select * from pending_media_deletes').all()).toEqual([])
  db.exec('delete from media_references;delete from media;')
  expect(db.prepare('select id from pending_media_deletes').get()?.id).toBe('m')
  db.close()
})
