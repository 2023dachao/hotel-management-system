import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { PlatformShell } from "@/components/platform/platform-shell";
import { requireCurrentUser } from "@/lib/auth";
import { getDefaultPathForPermissions } from "@/lib/navigation";

export default async function PlatformLayout({
  children
}: {
  children: ReactNode;
}) {
  const user = await requireCurrentUser();

  if (!user.isSuperAdmin) {
    redirect(getDefaultPathForPermissions(user.permissions));
  }

  return <PlatformShell user={user}>{children}</PlatformShell>;
}
