CREATE TABLE "live_sandbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"template" text,
	"url" text,
	"writes" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp (3) with time zone NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"stopped_at" timestamp (3) with time zone
);
--> statement-breakpoint
DROP TABLE "preview" CASCADE;--> statement-breakpoint
ALTER TABLE "live_sandbox" ADD CONSTRAINT "live_sandbox_id_run_id_fk" FOREIGN KEY ("id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "live_sandbox" ADD CONSTRAINT "live_sandbox_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "live_sandbox_one_per_kind_idx" ON "live_sandbox" USING btree ("user_id","kind") WHERE "live_sandbox"."stopped_at" is null;