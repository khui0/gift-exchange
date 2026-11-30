CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "swap_group" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"owner_id" text,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"banner" integer DEFAULT 1,
	"code" text NOT NULL,
	"closed" boolean,
	CONSTRAINT "swap_group_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "swap_group_match" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"group_id" integer NOT NULL,
	"sender_id" text NOT NULL,
	"recipient_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "swap_group_member" (
	"id" serial PRIMARY KEY NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	"group_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "swap_group_post" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"edited_at" timestamp,
	"group_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL,
	"pinned" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "swap_group_restriction" (
	"id" serial PRIMARY KEY NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"group_id" integer NOT NULL,
	"sender_id" text NOT NULL,
	"recipient_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "swap_group_wishlist_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group" ADD CONSTRAINT "swap_group_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_match" ADD CONSTRAINT "swap_group_match_group_id_swap_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."swap_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_match" ADD CONSTRAINT "swap_group_match_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_match" ADD CONSTRAINT "swap_group_match_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_member" ADD CONSTRAINT "swap_group_member_group_id_swap_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."swap_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_member" ADD CONSTRAINT "swap_group_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_post" ADD CONSTRAINT "swap_group_post_group_id_swap_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."swap_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_restriction" ADD CONSTRAINT "swap_group_restriction_group_id_swap_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."swap_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_restriction" ADD CONSTRAINT "swap_group_restriction_sender_id_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_restriction" ADD CONSTRAINT "swap_group_restriction_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swap_group_wishlist_item" ADD CONSTRAINT "swap_group_wishlist_item_member_id_swap_group_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."swap_group_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_sender_per_group" ON "swap_group_match" USING btree ("group_id","sender_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_recipient_per_group" ON "swap_group_match" USING btree ("group_id","recipient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_pair_per_group" ON "swap_group_match" USING btree ("group_id","sender_id","recipient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_member_per_group" ON "swap_group_member" USING btree ("group_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unique_restriction_per_group" ON "swap_group_restriction" USING btree ("group_id","sender_id","recipient_id");--> statement-breakpoint
CREATE INDEX "wishlist_item_member_idx" ON "swap_group_wishlist_item" USING btree ("member_id");