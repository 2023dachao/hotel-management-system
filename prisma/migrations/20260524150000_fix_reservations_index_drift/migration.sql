-- FixReservationsIndexDrift
-- PostgreSQL truncates identifiers longer than 63 bytes. The original
-- reservations room/date index was created with a too-long name and may exist
-- as "reservations_room_id_expected_check_in_date_expected_check_out_".
-- Prisma expects the deterministic 63-byte name ending with "__idx".
-- This migration only renames or recreates that index and never changes data.
DO $$
BEGIN
  IF to_regclass('public.reservations') IS NULL THEN
    RETURN;
  END IF;

  IF to_regclass('public.reservations_room_id_expected_check_in_date_expected_check_out_') IS NOT NULL
     AND to_regclass('public.reservations_room_id_expected_check_in_date_expected_check__idx') IS NULL THEN
    ALTER INDEX "reservations_room_id_expected_check_in_date_expected_check_out_"
    RENAME TO "reservations_room_id_expected_check_in_date_expected_check__idx";
  ELSIF to_regclass('public.reservations_room_id_expected_check_in_date_expected_check_out_') IS NOT NULL
     AND to_regclass('public.reservations_room_id_expected_check_in_date_expected_check__idx') IS NOT NULL THEN
    -- Both indexes have the same columns. Keep Prisma's expected index and
    -- remove the duplicate truncated index to avoid future drift reports.
    DROP INDEX "reservations_room_id_expected_check_in_date_expected_check_out_";
  ELSIF to_regclass('public.reservations_room_id_expected_check_in_date_expected_check__idx') IS NULL THEN
    CREATE INDEX "reservations_room_id_expected_check_in_date_expected_check__idx"
    ON "reservations"("room_id", "expected_check_in_date", "expected_check_out_date");
  END IF;
END
$$;
