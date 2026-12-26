CREATE TABLE "agent_connection" (
	"id" text PRIMARY KEY NOT NULL,
	"credentials" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"expired" boolean DEFAULT false NOT NULL,
	"paused_until" timestamp with time zone,
	"locked_by" uuid,
	"locked_until" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "run" ADD COLUMN "tokens" integer;