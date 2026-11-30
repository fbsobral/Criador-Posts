CREATE TABLE "platform_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"slides" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published_at" timestamp DEFAULT now() NOT NULL,
	"emailed_at" timestamp,
	"email_count" integer DEFAULT 0 NOT NULL,
	"created_by" text
);
--> statement-breakpoint
ALTER TABLE "platform_updates" ADD CONSTRAINT "platform_updates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "platform_updates_slug_idx" ON "platform_updates" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "platform_updates_published_idx" ON "platform_updates" USING btree ("published_at");