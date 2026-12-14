CREATE TABLE `comments` (
	`id` text PRIMARY KEY NOT NULL,
	`translation_id` text NOT NULL,
	`parent_id` text,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`author` integer NOT NULL,
	`state` text NOT NULL,
	`created_at` integer NOT NULL,
	`read_at` integer,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `thread` ON `comments` (`translation_id`,`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `moderation` ON `comments` (`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `inbox` ON `comments` (`author`,`read_at`,`created_at`);--> statement-breakpoint
ALTER TABLE `site` ADD `comments_enabled` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `content_translations` ADD `comments_open` integer DEFAULT 1 NOT NULL;