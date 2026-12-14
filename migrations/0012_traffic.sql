CREATE TABLE `daily_views` (
	`day` text NOT NULL,
	`translation_id` text NOT NULL,
	`source` text NOT NULL,
	`views` integer NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_source` ON `daily_views` (`day`,`translation_id`,`source`);--> statement-breakpoint
ALTER TABLE `site` ADD `analytics` integer DEFAULT 0 NOT NULL;