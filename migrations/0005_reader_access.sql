CREATE TABLE `path_history` (
	`path` text PRIMARY KEY NOT NULL,
	`translation_id` text NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `reader_grants` (
	`digest` text NOT NULL,
	`translation_id` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reader_access` ON `reader_grants` (`digest`,`translation_id`);--> statement-breakpoint
CREATE INDEX `reader_expiry` ON `reader_grants` (`expires`);--> statement-breakpoint
ALTER TABLE `site` ADD `post_pattern` text DEFAULT '/posts/{slug}' NOT NULL;--> statement-breakpoint
ALTER TABLE `content_translations` ADD `reader_salt` text;--> statement-breakpoint
ALTER TABLE `content_translations` ADD `reader_digest` text;