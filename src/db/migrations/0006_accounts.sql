ALTER TABLE "run" DROP CONSTRAINT "run_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "run" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;