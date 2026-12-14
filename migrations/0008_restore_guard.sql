CREATE TRIGGER restore_guard BEFORE INSERT ON restore_stage WHEN new.kind='commit'
BEGIN
  SELECT RAISE(ABORT,'nonempty site') WHERE EXISTS(SELECT 1 FROM contents)
    OR EXISTS(SELECT 1 FROM pending_media_deletes);
  SELECT RAISE(ABORT,'incomplete archive') WHERE
    (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='draft')<>json_extract(new.payload,'$.drafts')
    OR (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='revision')<>json_extract(new.payload,'$.revisions')
    OR (SELECT count(*) FROM restore_stage WHERE batch=new.batch AND kind='media')<>json_extract(new.payload,'$.media');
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
END;
