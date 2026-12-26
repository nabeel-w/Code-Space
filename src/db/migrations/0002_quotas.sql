ALTER TABLE "run" ADD COLUMN "kind" text DEFAULT 'snippet' NOT NULL;--> statement-breakpoint
ALTER TABLE "run" ADD COLUMN "credits" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "run" ADD COLUMN "vcpus" integer DEFAULT 1 NOT NULL;