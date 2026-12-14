CREATE TABLE `pending_media_deletes` (
	`id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
DROP INDEX `site_listing`;--> statement-breakpoint
CREATE INDEX `current_revision_lookup` ON `content_translations` (`current_revision`);--> statement-breakpoint
CREATE INDEX `site_listing` ON `content_translations` (`locale`,`visibility`,`trashed_at`,`published_at`,`id`);--> statement-breakpoint
ALTER TABLE `challenges` ADD `credential_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `device_id` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `browser` text;--> statement-breakpoint
ALTER TABLE `site` ADD `credential_version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `site` ADD `recovery_digest` text;--> statement-breakpoint
CREATE INDEX `media_age` ON `media` (`created_at`);