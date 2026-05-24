-- AddHotelSettings
-- Non-destructive per-hotel settings table. Existing hotel/business data is
-- preserved. Existing hotels receive one default settings row.
CREATE TABLE IF NOT EXISTS "hotel_settings" (
  "setting_id" UUID NOT NULL,
  "hotel_id" UUID NOT NULL,
  "logo_url" TEXT,
  "default_check_in_time" VARCHAR(5) NOT NULL DEFAULT '14:00',
  "default_check_out_time" VARCHAR(5) NOT NULL DEFAULT '12:00',
  "default_deposit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "enable_deposit" BOOLEAN NOT NULL DEFAULT true,
  "enable_reservation" BOOLEAN NOT NULL DEFAULT true,
  "enable_finance" BOOLEAN NOT NULL DEFAULT true,
  "receipt_title" VARCHAR(120),
  "receipt_footer" TEXT,
  "remark" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hotel_settings_pkey" PRIMARY KEY ("setting_id"),
  CONSTRAINT "hotel_settings_hotel_id_key" UNIQUE ("hotel_id"),
  CONSTRAINT "hotel_settings_hotel_id_fkey"
    FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "hotel_settings" (
  "setting_id",
  "hotel_id",
  "receipt_title",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid(),
  "hotel_id",
  "name",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "hotels"
ON CONFLICT ("hotel_id") DO NOTHING;
