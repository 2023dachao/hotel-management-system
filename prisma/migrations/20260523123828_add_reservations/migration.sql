-- RenameIndex
-- This migration was created after the reservation table migration, but its
-- directory timestamp is earlier. Keep it idempotent so a fresh database can
-- apply all local migrations safely even when this migration is encountered
-- before the reservation table exists.
DO $$
BEGIN
  IF to_regclass('public.reservations_room_id_expected_check_in_date_expected_check_out_') IS NOT NULL
     AND to_regclass('public.reservations_room_id_expected_check_in_date_expected_check__idx') IS NULL THEN
    ALTER INDEX "reservations_room_id_expected_check_in_date_expected_check_out_"
    RENAME TO "reservations_room_id_expected_check_in_date_expected_check__idx";
  END IF;
END
$$;
