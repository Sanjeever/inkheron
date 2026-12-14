CREATE TRIGGER restore_business_guard BEFORE INSERT ON restore_stage WHEN new.kind='commit'
BEGIN
  SELECT RAISE(ABORT,'nonempty site') WHERE EXISTS(SELECT 1 FROM media)
    OR EXISTS(SELECT 1 FROM showcases);
END;
--> statement-breakpoint
CREATE TRIGGER verify_business BEFORE INSERT ON restore_stage WHEN new.kind='verify'
BEGIN
  SELECT RAISE(ABORT,'incomplete archive') WHERE
    (SELECT count(*) FROM comments)<>coalesce(new.payload->>'$.features.comments',0)
    OR (SELECT count(*) FROM daily_views)<>coalesce(new.payload->>'$.features.daily_views',0)
    OR (SELECT count(*) FROM showcases)<>coalesce(new.payload->>'$.features.showcases',0)
    OR EXISTS(SELECT 1 FROM comments c WHERE c.parent_id IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM comments p WHERE p.id=c.parent_id AND p.id<>c.id AND p.translation_id=c.translation_id
    ));
END;
