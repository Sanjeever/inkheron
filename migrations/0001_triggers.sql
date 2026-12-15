CREATE TRIGGER reset_sessions AFTER UPDATE OF credential ON site
BEGIN
  DELETE FROM sessions;
  DELETE FROM challenges;
END;
--> statement-breakpoint
CREATE TRIGGER queue_media_delete AFTER DELETE ON media
BEGIN
  INSERT INTO pending_media_deletes(id) VALUES (old.id);
END;
--> statement-breakpoint
CREATE VIRTUAL TABLE publication_search USING fts5(
  revision_id UNINDEXED, title, tags, description, markdown, tokenize='trigram'
);
--> statement-breakpoint
CREATE TRIGGER reindex_publication
AFTER UPDATE OF current_revision, visibility, trashed_at ON content_translations
BEGIN
  DELETE FROM publication_search WHERE rowid=old.rowid;
  INSERT INTO publication_search(rowid,revision_id,title,tags,description,markdown)
  SELECT new.rowid,id,title,tags,description,markdown FROM content_revisions
  WHERE id=new.current_revision AND new.visibility='public' AND new.trashed_at IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER index_tags AFTER INSERT ON content_revisions
BEGIN
  INSERT OR IGNORE INTO revision_tags
  SELECT new.id,trim(value) FROM json_each(replace(replace(json_array(new.tags),'，',','),',','","'))
  WHERE trim(value)<>'';
END;
--> statement-breakpoint
CREATE TRIGGER reserve_path BEFORE UPDATE OF path ON content_translations
WHEN new.path IS NOT NULL AND EXISTS (
  SELECT 1 FROM path_history WHERE path=new.path AND translation_id<>new.id
)
BEGIN
  SELECT RAISE(ABORT, 'reserved path');
END;
--> statement-breakpoint
CREATE TRIGGER remember_path AFTER UPDATE OF path ON content_translations
WHEN old.path IS NOT new.path
BEGIN
  DELETE FROM path_history WHERE path=new.path AND translation_id=new.id;
  INSERT INTO path_history(path,translation_id) SELECT old.path,old.id WHERE old.path IS NOT NULL;
END;
--> statement-breakpoint
CREATE TRIGGER revoke_readers AFTER UPDATE ON content_translations
WHEN old.reader_digest IS NOT new.reader_digest OR new.trashed_at IS NOT NULL
  OR new.current_revision IS NULL OR new.visibility<>'password'
BEGIN
  DELETE FROM reader_grants WHERE translation_id=new.id;
END;
--> statement-breakpoint
CREATE TRIGGER restore_guard BEFORE INSERT ON restore_stage WHEN new.kind='commit'
BEGIN
  SELECT RAISE(ABORT,'nonempty site') WHERE EXISTS(SELECT 1 FROM contents)
    OR EXISTS(SELECT 1 FROM pending_media_deletes)
    OR EXISTS(SELECT 1 FROM media)
    OR EXISTS(SELECT 1 FROM showcases);
  SELECT RAISE(ABORT,'incomplete archive') WHERE
    (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='draft') IS NOT (new.payload->>'$.drafts')
    OR (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='revision') IS NOT (new.payload->>'$.revisions')
    OR (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='media') IS NOT (new.payload->>'$.media');
END;
--> statement-breakpoint
CREATE TRIGGER restore_integrity BEFORE INSERT ON restore_stage WHEN new.kind='verify'
BEGIN
  SELECT RAISE(ABORT,'invalid revision') WHERE EXISTS(
    SELECT 1 FROM content_translations t WHERE current_revision IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM content_revisions r WHERE r.id=t.current_revision AND r.translation_id=t.id)
  );
  SELECT RAISE(ABORT,'invalid alias') WHERE EXISTS(
    SELECT 1 FROM path_history a JOIN content_translations t ON a.path=t.path
  );
  SELECT RAISE(ABORT,'incomplete archive') WHERE
    (SELECT count(*) FROM comments) IS NOT (new.payload->>'$.features.comments')
    OR (SELECT count(*) FROM daily_views) IS NOT (new.payload->>'$.features.daily_views')
    OR (SELECT count(*) FROM showcases) IS NOT (new.payload->>'$.features.showcases')
    OR EXISTS(SELECT 1 FROM comments c WHERE c.parent_id IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM comments p WHERE p.id=c.parent_id AND p.id<>c.id AND p.translation_id=c.translation_id
    ));
END;
