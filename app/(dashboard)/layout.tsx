import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireCurrentUser } from "@/lib/auth";
import { getDefaultPathForPermissions } from "@/lib/navigation";

export default async function DashboardLayout({
  children
}: {
  children: ReactNode;
}) {
  const user = await requireCurrentUser();

  if (user.isSuperAdmin || !user.hotelId) {
    redirect(getDefaultPathForPermissions(user.permissions));
  }

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
