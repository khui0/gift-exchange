CREATE TABLE "swap_group_post" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"group_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "swap_group_post" ADD CONSTRAINT "swap_group_post_group_id_swap_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."swap_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_post" ADD CONSTRAINT "swap_group_post_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;