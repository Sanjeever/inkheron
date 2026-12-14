CREATE TABLE `restore_stage` (
	`batch` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `restore_item` ON `restore_stage` (`batch`,`kind`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `reader_salt_lookup` ON `content_translations` (`reader_salt`);