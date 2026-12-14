CREATE TABLE `revision_tags` (
	`revision_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `content_revisions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `revision_tag` ON `revision_tags` (`revision_id`,`name`);--> statement-breakpoint
CREATE INDEX `tag_lookup` ON `revision_tags` (`name`,`revision_id`);--> statement-breakpoint
CREATE TABLE `series` (
	`translation_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`translation_id`) REFERENCES `content_translations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `series_order` ON `series` (`name`,`position`,`translation_id`);
--> statement-breakpoint
INSERT OR IGNORE INTO revision_tags
SELECT r.id,trim(j.value) FROM content_revisions r,
json_each(replace(replace(json_array(r.tags),'，',','),',','","')) j WHERE trim(j.value)<>'';
--> statement-breakpoint
CREATE TRIGGER index_tags AFTER INSERT ON content_revisions
BEGIN
  INSERT OR IGNORE INTO revision_tags
  SELECT new.id,trim(value) FROM json_each(replace(replace(json_array(new.tags),'，',','),',','","'))
  WHERE trim(value)<>'';
END;
