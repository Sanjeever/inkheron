ALTER TABLE `site` ADD `logo_id` text REFERENCES media(id);--> statement-breakpoint
ALTER TABLE `site` ADD `favicon_id` text REFERENCES media(id);