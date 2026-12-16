ALTER TABLE `site` ADD `avatar_id` text REFERENCES media(id);--> statement-breakpoint
ALTER TABLE `site` ADD `bio` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `site` ADD `footer` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `site` ADD `navigation` text DEFAULT '[]' NOT NULL;