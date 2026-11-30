ALTER TABLE "swap_group_post" ALTER COLUMN "edited_at" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "swap_group_post" ALTER COLUMN "edited_at" DROP NOT NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'swap_group_post'
      AND column_name = 'edited_at'
      AND data_type = 'boolean'
  ) THEN
    -- The legacy flag contains no edit date, so leave those dates unknown.
    ALTER TABLE "swap_group_post"
      ALTER COLUMN "edited_at" TYPE timestamp USING NULL::timestamp;
  END IF;
END $$;
