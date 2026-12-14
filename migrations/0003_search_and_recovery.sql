UPDATE sessions SET device_id = lower(hex(randomblob(16))) WHERE device_id IS NULL;
--> statement-breakpoint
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
INSERT INTO publication_search(rowid,revision_id,title,tags,description,markdown)
SELECT t.rowid,r.id,r.title,r.tags,r.description,r.markdown
FROM content_translations t JOIN content_revisions r ON r.id=t.current_revision
WHERE t.visibility='public' AND t.trashed_at IS NULL;
--> statement-breakpoint
CREATE TRIGGER reindex_publication
AFTER UPDATE OF current_revision, visibility, trashed_at ON content_translations
BEGIN
  DELETE FROM publication_search WHERE rowid=old.rowid;
  INSERT INTO publication_search(rowid,revision_id,title,tags,description,markdown)
  SELECT new.rowid,id,title,tags,description,markdown FROM content_revisions
  WHERE id=new.current_revision AND new.visibility='public' AND new.trashed_at IS NULL;
END;
