CREATE TABLE "swap_group_wishlist_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "swap_group_wishlist_item" ADD CONSTRAINT "swap_group_wishlist_item_user_id_swap_group_member_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."swap_group_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wishlist_item_member_idx" ON "swap_group_wishlist_item" USING btree ("user_id");