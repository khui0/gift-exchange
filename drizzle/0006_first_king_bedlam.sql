ALTER TABLE "swap_group_wishlist_item" RENAME COLUMN "user_id" TO "member_id";--> statement-breakpoint
ALTER TABLE "swap_group_wishlist_item" DROP CONSTRAINT "swap_group_wishlist_item_user_id_swap_group_member_id_fk";
--> statement-breakpoint
DROP INDEX "wishlist_item_member_idx";--> statement-breakpoint
ALTER TABLE "swap_group_wishlist_item" ADD CONSTRAINT "swap_group_wishlist_item_member_id_swap_group_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."swap_group_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wishlist_item_member_idx" ON "swap_group_wishlist_item" USING btree ("member_id");