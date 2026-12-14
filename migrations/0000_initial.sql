CREATE TABLE `challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contents` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `content_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`description` text NOT NULL,
	`tags` text NOT NULL,
	`markdown` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `media_references` (
	`revision_id` text NOT NULL,
	`media_id` text NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `content_revisions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_usage` ON `media_references` (`media_id`,`revision_id`);--> statement-breakpoint
CREATE TABLE `content_renders` (
	`id` text PRIMARY KEY NOT NULL,
	`html` text NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `content_revisions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `content_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`translation_id` text NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`tags` text NOT NULL,
	`markdown` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `snapshot` ON `content_revisions` (`translation_id`,`version`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `site` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`author` text NOT NULL,
	`locale` text NOT NULL,
	`timezone` text NOT NULL,
	`username` text NOT NULL,
	`credential` text NOT NULL,
	`layout` text DEFAULT 'index' NOT NULL,
	CONSTRAINT "single_site" CHECK("site"."id"=1)
);
--> statement-breakpoint
CREATE TABLE `content_translations` (
	`id` text PRIMARY KEY NOT NULL,
	`content_id` text NOT NULL,
	`locale` text NOT NULL,
	`current_revision` text,
	`published_at` integer,
	`visibility` text DEFAULT 'public' NOT NULL,
	`path` text,
	`trashed_at` integer,
	FOREIGN KEY (`content_id`) REFERENCES `contents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `translation_language` ON `content_translations` (`content_id`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `live_path` ON `content_translations` (`path`);--> statement-breakpoint
CREATE INDEX `site_listing` ON `content_translations` (`locale`,`visibility`,`trashed_at`,`published_at`);