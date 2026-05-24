-- CreateEnum
CREATE TYPE "hotel_status" AS ENUM ('active', 'inactive');

-- CreateTable
CREATE TABLE "hotels" (
    "hotel_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" TEXT,
    "phone" VARCHAR(30),
    "status" "hotel_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "hotels_pkey" PRIMARY KEY ("hotel_id")
);

-- Seed default hotel for existing single-hotel data.
INSERT INTO "hotels" (
  "hotel_id",
  "name",
  "address",
  "phone",
  "status",
  "created_at",
  "updated_at"
)
VALUES (
  '00000000-0000-0000-0000-000000000001'::uuid,
  '默认酒店',
  NULL,
  NULL,
  'active'::hotel_status,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("hotel_id") DO NOTHING;

-- Add hotel_id columns and backfill existing data to the default hotel.
ALTER TABLE "employees"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "room_types"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "rooms"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "guests"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "check_ins"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "reservations"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "check_outs"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "finance_transactions"
ADD COLUMN "hotel_id" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'::uuid;

ALTER TABLE "operation_logs"
ADD COLUMN "hotel_id" UUID;

UPDATE "operation_logs"
SET "hotel_id" = '00000000-0000-0000-0000-000000000001'::uuid
WHERE "hotel_id" IS NULL;

-- Avoid silently assigning future data to the default hotel if application code misses hotel_id.
ALTER TABLE "employees" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "room_types" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "rooms" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "guests" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "check_ins" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "reservations" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "check_outs" ALTER COLUMN "hotel_id" DROP DEFAULT;
ALTER TABLE "finance_transactions" ALTER COLUMN "hotel_id" DROP DEFAULT;

-- Replace global unique constraints with hotel-scoped uniqueness where needed.
ALTER TABLE "employees" DROP CONSTRAINT IF EXISTS "employees_phone_key";
ALTER TABLE "room_types" DROP CONSTRAINT IF EXISTS "room_types_room_type_code_key";
ALTER TABLE "room_types" DROP CONSTRAINT IF EXISTS "room_types_room_type_name_key";
ALTER TABLE "rooms" DROP CONSTRAINT IF EXISTS "rooms_room_no_key";
ALTER TABLE "guests" DROP CONSTRAINT IF EXISTS "guests_phone_key";
ALTER TABLE "guests" DROP CONSTRAINT IF EXISTS "guests_id_card_no_key";

ALTER TABLE "employees"
ADD CONSTRAINT "employees_hotel_id_phone_key" UNIQUE ("hotel_id", "phone");

ALTER TABLE "room_types"
ADD CONSTRAINT "room_types_hotel_id_room_type_code_key" UNIQUE ("hotel_id", "room_type_code");

ALTER TABLE "room_types"
ADD CONSTRAINT "room_types_hotel_id_room_type_name_key" UNIQUE ("hotel_id", "room_type_name");

ALTER TABLE "rooms"
ADD CONSTRAINT "rooms_hotel_id_room_no_key" UNIQUE ("hotel_id", "room_no");

ALTER TABLE "guests"
ADD CONSTRAINT "guests_hotel_id_phone_key" UNIQUE ("hotel_id", "phone");

ALTER TABLE "guests"
ADD CONSTRAINT "guests_hotel_id_id_card_no_key" UNIQUE ("hotel_id", "id_card_no");

-- Create indexes.
CREATE INDEX "hotels_status_idx" ON "hotels"("status");
CREATE INDEX "employees_hotel_id_idx" ON "employees"("hotel_id");
CREATE INDEX "room_types_hotel_id_idx" ON "room_types"("hotel_id");
CREATE INDEX "rooms_hotel_id_idx" ON "rooms"("hotel_id");
CREATE INDEX "guests_hotel_id_idx" ON "guests"("hotel_id");
CREATE INDEX "check_ins_hotel_id_idx" ON "check_ins"("hotel_id");
CREATE INDEX "reservations_hotel_id_idx" ON "reservations"("hotel_id");
CREATE INDEX "check_outs_hotel_id_idx" ON "check_outs"("hotel_id");
CREATE INDEX "finance_transactions_hotel_id_idx" ON "finance_transactions"("hotel_id");
CREATE INDEX "operation_logs_hotel_id_idx" ON "operation_logs"("hotel_id");

-- Add foreign keys.
ALTER TABLE "employees"
ADD CONSTRAINT "employees_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "room_types"
ADD CONSTRAINT "room_types_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "rooms"
ADD CONSTRAINT "rooms_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "guests"
ADD CONSTRAINT "guests_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "check_ins"
ADD CONSTRAINT "check_ins_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reservations"
ADD CONSTRAINT "reservations_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "check_outs"
ADD CONSTRAINT "check_outs_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "finance_transactions"
ADD CONSTRAINT "finance_transactions_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "operation_logs"
ADD CONSTRAINT "operation_logs_hotel_id_fkey"
FOREIGN KEY ("hotel_id") REFERENCES "hotels"("hotel_id")
ON DELETE SET NULL ON UPDATE CASCADE;
