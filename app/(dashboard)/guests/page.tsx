import { GuestsClient } from "@/components/guests/guests-client";
import { serializeGuest } from "@/lib/guest-api";
import { listGuestSummaries } from "@/lib/guest-queries";
import { requirePagePermission } from "@/lib/permissions";

export default async function GuestsPage() {
  const user = await requirePagePermission("guests.view");

  const guests = await listGuestSummaries(user.hotelId!);

  return <GuestsClient initialGuests={guests.map(serializeGuest)} />;
}
