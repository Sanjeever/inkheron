CREATE TABLE `path_history` (
	`path` text PRIMARY KEY NOT NULL,
	`translation_id` text NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`credential_version` integer DEFAULT 0 NOT NULL,
	`state` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE `contents` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `content_kind` ON `contents` (`kind`,`id`);--> statement-breakpoint
CREATE TABLE `content_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`description` text NOT NULL,
	`tags` text NOT NULL,
	`markdown` text NOT NULL,
	`draft_visibility` text NOT NULL,
	`draft_password_listed` integer NOT NULL,
	`draft_publish_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE no action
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
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `media_age` ON `media` (`created_at`);--> statement-breakpoint
CREATE TABLE `pending_media_deletes` (
	`id` text PRIMARY KEY NOT NULL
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
CREATE INDEX `revision_images` ON `media_references` (`revision_id`);--> statement-breakpoint
CREATE TABLE `content_renders` (
	`id` text PRIMARY KEY NOT NULL,
	`html` text NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `content_revisions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `restore_stage` (
	`batch` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `restore_item` ON `restore_stage` (`batch`,`kind`,`id`);--> statement-breakpoint
CREATE TABLE `revision_tags` (
	`revision_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `content_revisions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `revision_tag` ON `revision_tags` (`revision_id`,`name`);--> statement-breakpoint
CREATE INDEX `tag_lookup` ON `revision_tags` (`name`,`revision_id`);--> statement-breakpoint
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
	`device_id` text NOT NULL,
	`browser` text,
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
	`credential_version` integer DEFAULT 1 NOT NULL,
	`recovery_digest` text,
	`post_pattern` text DEFAULT '/posts/{slug}' NOT NULL,
	`logo_id` text,
	`favicon_id` text,
	`comments_enabled` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`logo_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`favicon_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action,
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
	`password_listed` integer DEFAULT 0 NOT NULL,
	`reader_salt` text,
	`reader_digest` text,
	`path` text,
	`trashed_at` integer,
	`comments_open` integer DEFAULT 1 NOT NULL,
	`import_key` text,
	FOREIGN KEY (`content_id`) REFERENCES `contents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `content_translations_import_key_unique` ON `content_translations` (`import_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `translation_language` ON `content_translations` (`content_id`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `live_path` ON `content_translations` (`path`);--> statement-breakpoint
CREATE INDEX `current_revision_lookup` ON `content_translations` (`current_revision`);--> statement-breakpoint
CREATE UNIQUE INDEX `reader_salt_lookup` ON `content_translations` (`reader_salt`);--> statement-breakpoint
CREATE INDEX `reader_listing` ON `content_translations` (`locale`,`published_at`,`id`) WHERE trashed_at is null and (visibility='public' or (visibility='password' and password_listed=1));--> statement-breakpoint
CREATE INDEX `site_listing` ON `content_translations` (`locale`,`visibility`,`trashed_at`,`published_at`,`id`);