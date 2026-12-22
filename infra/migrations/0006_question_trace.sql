CREATE TABLE `question_trace` (
	`id` text PRIMARY KEY NOT NULL,
	`company_id` text NOT NULL,
	`question` text NOT NULL,
	`route` text NOT NULL,
	`locations` text NOT NULL,
	`answer` text NOT NULL,
	`latency_ms` integer NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`created_at` integer NOT NULL
);
