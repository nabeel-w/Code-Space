CREATE TABLE "run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"language" text NOT NULL,
	"status" text NOT NULL,
	"verdict" text NOT NULL,
	"threat_score" integer NOT NULL,
	"findings" jsonb NOT NULL,
	"duration_ms" integer,
	"cpu_ms" integer,
	"sandbox_ms" integer,
	"network_bytes" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "run_user_created_idx" ON "run" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "run_created_idx" ON "run" USING btree ("created_at");