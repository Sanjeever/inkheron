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
