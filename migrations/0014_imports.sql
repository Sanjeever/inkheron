ALTER TABLE `content_translations` ADD `import_key` text;--> statement-breakpoint
ALTER TABLE `content_translations` ADD `suggested_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `content_translations_import_key_unique` ON `content_translations` (`import_key`);