CREATE TABLE `showcases` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`links` text NOT NULL,
	`image_id` text,
	`position` integer NOT NULL,
	`visible` integer NOT NULL,
	FOREIGN KEY (`image_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `showcase_page` ON `showcases` (`kind`,`locale`,`position`,`id`);--> statement-breakpoint
CREATE INDEX `showcase_media` ON `showcases` (`image_id`);--> statement-breakpoint
ALTER TABLE `site` ADD `extensions` integer DEFAULT 0 NOT NULL;