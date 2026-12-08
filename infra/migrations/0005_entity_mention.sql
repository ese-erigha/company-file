CREATE TABLE `entity` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `entity_mention` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_id` text NOT NULL,
	`chunk_id` text NOT NULL
);
