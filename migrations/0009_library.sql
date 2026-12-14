CREATE TABLE library_refs AS SELECT revision_id,media_id FROM media_references;--> statement-breakpoint
DELETE FROM media_references;--> statement-breakpoint
CREATE TABLE `__new_media` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_media`("id", "owner", "name", "mime", "size", "created_at") SELECT "id", "owner", "name", "mime", "size", "created_at" FROM `media`;--> statement-breakpoint
DROP TABLE `media`;--> statement-breakpoint
ALTER TABLE `__new_media` RENAME TO `media`;--> statement-breakpoint
INSERT INTO media_references SELECT revision_id,media_id FROM library_refs;--> statement-breakpoint
DROP TABLE library_refs;--> statement-breakpoint
CREATE TRIGGER queue_media_delete AFTER DELETE ON media
BEGIN
  INSERT INTO pending_media_deletes(id) VALUES (old.id);
END;
--> statement-breakpoint
CREATE INDEX `media_age` ON `media` (`created_at`);
